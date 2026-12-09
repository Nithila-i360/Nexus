import 'server-only';
import mongoose, { type Connection } from 'mongoose';

/** Dev aid: one line per MongoDB command, to count queries per page load. */
if (process.env.NEXUS_DEBUG_QUERIES) {
  mongoose.set('debug', (collection: string, method: string, query: unknown) =>
    console.log(`[mongo] ${collection}.${method} ${JSON.stringify(query)}`),
  );
}

type Connecting = {
  status: 'connecting';
  uri: string;
  connection: Connection;
  promise: Promise<Connection>;
};

type State =
  | { status: 'idle' }
  | Connecting
  | { status: 'connected'; uri: string; connection: Connection };

const IDLE: State = { status: 'idle' };

const processState = globalThis as typeof globalThis & {
  nexusConnection?: State;
};

const getState = (): State => processState.nexusConnection ?? IDLE;
const setState = (state: State) => {
  processState.nexusConnection = state;
};

/** Connecting to a different database while one is already connected. The
 *  agent has to Leave first — that also resets tunnels, AWS and the cache. */
export class AlreadyConnectedError extends Error {
  constructor() {
    super('Already connected to a different database.');
  }
}

/** A different URI was submitted while another attempt is still in flight. */
export class ConnectionBusyError extends Error {
  constructor() {
    super('A connection attempt is already in progress.');
  }
}

/** Thrown to awaiters of an attempt that was cancelled or superseded
 *  before it finished — it never becomes the active connection. */
export class ConnectionCancelledError extends Error {
  constructor() {
    super('Connection attempt cancelled');
  }
}

/** Set means we meant to be connected: `disconnect` clears it. Deliberately
 *  not gated on `readyState` — it drops to 0 whenever the primary is briefly
 *  unreachable (e.g. a DNS blip), and the driver reconnects on its own. */
export function getActiveConnection() {
  const state = getState();
  return state.status === 'connected' ? state.connection : undefined;
}

export async function connect(uri: string): Promise<Connection> {
  const state = getState();
  if (state.status === 'connected') {
    if (state.uri !== uri) throw new AlreadyConnectedError();
    return state.connection;
  }
  if (state.status === 'connecting') {
    // Same URI (e.g. a refresh mid-connect) shares the attempt.
    if (state.uri !== uri) throw new ConnectionBusyError();
    return state.promise;
  }

  const connection = mongoose.createConnection(uri, {
    connectTimeoutMS: 10_000,
    serverSelectionTimeoutMS: 10_000,
    maxPoolSize: 5,
    autoCreate: false,
    autoIndex: false,
  });
  // The attempt installs itself once, inside the shared promise, and only if
  // it is still the current state — so a cancelled attempt can never become
  // active, and every awaiter sees the same outcome.
  const attempt: Connecting = {
    status: 'connecting',
    uri,
    connection,
    promise: connection.asPromise().then(
      (opened) => {
        if (getState() !== attempt) throw new ConnectionCancelledError();
        setState({ status: 'connected', uri, connection: opened });
        return opened;
      },
      (error) => {
        if (getState() !== attempt) throw new ConnectionCancelledError();
        setState(IDLE);
        connection.destroy().catch(() => {});
        throw error;
      },
    ),
  };
  setState(attempt);
  return attempt.promise;
}

/** Drops the in-flight attempt, if any; no-op otherwise. Mongoose can't abort
 *  a handshake — `destroy()` on a connecting connection waits for open/error,
 *  then closes — so the socket is cleaned up in the background. `destroy`
 *  rather than `close`: it also drops the connection from
 *  `mongoose.connections`, which `close` leaves behind. */
export function cancel() {
  const state = getState();
  if (state.status !== 'connecting') return;

  setState(IDLE);
  state.connection.destroy().catch(() => {});
}

/** Back to idle from any state. Leave calls this. */
export async function disconnect() {
  const state = getState();
  if (state.status === 'idle') return;
  if (state.status === 'connecting') return cancel();

  setState(IDLE);
  await state.connection.destroy();
}
