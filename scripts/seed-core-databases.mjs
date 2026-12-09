import mongoose from 'mongoose';
import { createHash } from 'node:crypto';

const URI = process.env.MONGODB_URI;
if (!URI) throw new Error('MONGODB_URI is required');

const SEED_SOURCE = 'codex-realistic-v1';
const now = new Date();

const databaseSpecs = {
  useu_core: [
    {
      name: 'Northstar Logistics Group',
      ticker: 'NLG',
      tenant: 'northstar-logistics',
      description: 'Transatlantic distribution and fulfilment operations.',
      group: 'Distribution Operations',
      sites: [
        {
          name: 'Thames Distribution Campus',
          timezone: 'Europe/London',
          category: 'logistics',
          gates: ['Vehicle Gatehouse', 'Staff Security Entrance'],
        },
        {
          name: 'Rotterdam Fulfilment Hub',
          timezone: 'Europe/Amsterdam',
          category: 'fulfilment',
          gates: ['Dock Security Portal'],
        },
      ],
    },
    {
      name: 'Meridian Health Network',
      ticker: 'MHN',
      tenant: 'meridian-health',
      description: 'Multi-site clinical and research facilities.',
      group: 'Clinical Facilities',
      sites: [
        {
          name: 'Boston Clinical Campus',
          timezone: 'America/New_York',
          category: 'healthcare',
          gates: ['Main Lobby Access', 'Emergency Services Entry'],
        },
      ],
    },
    {
      name: 'Atelier Retail Collective',
      ticker: 'ARC',
      tenant: 'atelier-retail',
      description: 'Premium retail destinations across Europe and the US.',
      group: 'Store Operations',
      sites: [
        {
          name: 'Chicago Flagship',
          timezone: 'America/Chicago',
          category: 'retail',
          gates: ['Michigan Avenue Entrance'],
        },
        {
          name: 'Paris Gallery',
          timezone: 'Europe/Paris',
          category: 'retail',
          gates: ['Rue de Rivoli Entrance'],
        },
      ],
    },
  ],
  dtvd_core: [
    {
      name: 'Southern Cross Transit',
      ticker: 'SCT',
      tenant: 'southern-cross-transit',
      description: 'Passenger interchange and rail operations.',
      group: 'Transit Operations',
      sites: [
        {
          name: 'Melbourne Operations Centre',
          timezone: 'Australia/Melbourne',
          category: 'transit',
          gates: ['Control Centre Entry', 'Platform Staff Access'],
        },
        {
          name: 'Sydney Interchange',
          timezone: 'Australia/Sydney',
          category: 'transit',
          gates: ['Concourse Barrier Line'],
        },
      ],
    },
    {
      name: 'Pacific Cold Chain',
      ticker: 'PCC',
      tenant: 'pacific-cold-chain',
      description: 'Temperature-controlled warehousing and freight handling.',
      group: 'Warehouse Operations',
      sites: [
        {
          name: 'Port Botany Cold Store',
          timezone: 'Australia/Sydney',
          category: 'cold-storage',
          gates: ['Freight Vehicle Entry', 'Refrigerated Warehouse Access'],
        },
      ],
    },
    {
      name: 'Horizon Civic Services',
      ticker: 'HCS',
      tenant: 'horizon-civic',
      description: 'Public administration and community service facilities.',
      group: 'Civic Facilities',
      sites: [
        {
          name: 'Brisbane Civic Campus',
          timezone: 'Australia/Brisbane',
          category: 'government',
          gates: ['Public Reception', 'Secure Administration Entry'],
        },
      ],
    },
  ],
};

const sectors = [
  {
    name: 'Logistics Partners',
    category: 'logistics',
    facility: 'Distribution Centre',
  },
  {
    name: 'Health Services',
    category: 'healthcare',
    facility: 'Clinical Centre',
  },
  {
    name: 'Retail Group',
    category: 'retail',
    facility: 'Flagship Store',
  },
  {
    name: 'Advanced Manufacturing',
    category: 'manufacturing',
    facility: 'Production Campus',
  },
  {
    name: 'Hospitality Group',
    category: 'hospitality',
    facility: 'Operations Centre',
  },
  {
    name: 'Data Systems',
    category: 'technology',
    facility: 'Data Centre',
  },
  {
    name: 'Food Distribution',
    category: 'food-distribution',
    facility: 'Cold Store',
  },
  {
    name: 'Property Services',
    category: 'property',
    facility: 'Commercial Campus',
  },
  {
    name: 'Renewable Energy',
    category: 'energy',
    facility: 'Operations Hub',
  },
  {
    name: 'Financial Services',
    category: 'finance',
    facility: 'Regional Office',
  },
];

const regionalCatalogues = {
  useu_core: {
    adjectives: [
      'Alder',
      'Beacon',
      'Cedar',
      'Evergreen',
      'Granite',
      'Harbor',
      'Ironwood',
      'Juniper',
      'Monarch',
      'Northstar',
      'Oakmont',
      'Redwood',
      'Sterling',
    ],
    nouns: ['Bridge', 'Field', 'Point', 'Ridge'],
    locations: [
      ['London', 'Europe/London'],
      ['Manchester', 'Europe/London'],
      ['Dublin', 'Europe/Dublin'],
      ['Amsterdam', 'Europe/Amsterdam'],
      ['Rotterdam', 'Europe/Amsterdam'],
      ['Brussels', 'Europe/Brussels'],
      ['Paris', 'Europe/Paris'],
      ['Berlin', 'Europe/Berlin'],
      ['Frankfurt', 'Europe/Berlin'],
      ['Madrid', 'Europe/Madrid'],
      ['Milan', 'Europe/Rome'],
      ['Stockholm', 'Europe/Stockholm'],
      ['Copenhagen', 'Europe/Copenhagen'],
      ['Vienna', 'Europe/Vienna'],
      ['Zurich', 'Europe/Zurich'],
      ['Warsaw', 'Europe/Warsaw'],
      ['Boston', 'America/New_York'],
      ['New York', 'America/New_York'],
      ['Philadelphia', 'America/New_York'],
      ['Chicago', 'America/Chicago'],
      ['Dallas', 'America/Chicago'],
      ['Denver', 'America/Denver'],
      ['Seattle', 'America/Los_Angeles'],
      ['San Francisco', 'America/Los_Angeles'],
      ['Los Angeles', 'America/Los_Angeles'],
      ['Atlanta', 'America/New_York'],
    ],
  },
  dtvd_core: {
    adjectives: [
      'Acacia',
      'Banksia',
      'Coral',
      'Daintree',
      'Eucalyptus',
      'Flinders',
      'Harbour',
      'Kakadu',
      'Mallee',
      'Pacific',
      'Southern',
      'Tasman',
      'Wattle',
    ],
    nouns: ['Coast', 'Ridge', 'Point', 'Valley'],
    locations: [
      ['Sydney', 'Australia/Sydney'],
      ['Parramatta', 'Australia/Sydney'],
      ['Newcastle', 'Australia/Sydney'],
      ['Wollongong', 'Australia/Sydney'],
      ['Melbourne', 'Australia/Melbourne'],
      ['Geelong', 'Australia/Melbourne'],
      ['Ballarat', 'Australia/Melbourne'],
      ['Brisbane', 'Australia/Brisbane'],
      ['Gold Coast', 'Australia/Brisbane'],
      ['Sunshine Coast', 'Australia/Brisbane'],
      ['Adelaide', 'Australia/Adelaide'],
      ['Perth', 'Australia/Perth'],
      ['Fremantle', 'Australia/Perth'],
      ['Canberra', 'Australia/Sydney'],
      ['Hobart', 'Australia/Hobart'],
      ['Launceston', 'Australia/Hobart'],
      ['Darwin', 'Australia/Darwin'],
      ['Alice Springs', 'Australia/Darwin'],
      ['Cairns', 'Australia/Brisbane'],
      ['Townsville', 'Australia/Brisbane'],
      ['Toowoomba', 'Australia/Brisbane'],
      ['Bendigo', 'Australia/Melbourne'],
      ['Albury', 'Australia/Sydney'],
      ['Mackay', 'Australia/Brisbane'],
      ['Rockhampton', 'Australia/Brisbane'],
      ['Broome', 'Australia/Perth'],
    ],
  },
};

function slug(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function generatedOrganizations(database, count) {
  const catalogue = regionalCatalogues[database];
  const organizations = [];
  for (let index = 0; index < count; index += 1) {
    const adjective = catalogue.adjectives[index % catalogue.adjectives.length];
    const noun =
      catalogue.nouns[
        Math.floor(index / catalogue.adjectives.length) % catalogue.nouns.length
      ];
    const sector = sectors[index % sectors.length];
    const [location, timezone] =
      catalogue.locations[index % catalogue.locations.length];
    const name = `${adjective} ${noun} ${sector.name}`;
    const tenant = slug(name);
    const gates = ['Main Security Entrance'];
    if (index % 4 === 0) gates.push('Service and Deliveries Access');
    organizations.push({
      name,
      ticker:
        `${adjective.slice(0, 2)}${noun.slice(0, 1)}${String(index + 1).padStart(2, '0')}`.toUpperCase(),
      tenant,
      description: `${sector.name} operating from ${location}.`,
      group: `${location} Operations`,
      sites: [
        {
          name: `${location} ${sector.facility}`,
          timezone,
          category: sector.category,
          gates,
        },
      ],
    });
  }
  return organizations;
}

for (const database of Object.keys(databaseSpecs)) {
  databaseSpecs[database].push(...generatedOrganizations(database, 52));
}

function objectId(database, collection, key) {
  const hex = createHash('sha256')
    .update(`${SEED_SOURCE}:${database}:${collection}:${key}`)
    .digest('hex')
    .slice(0, 24);
  return new mongoose.Types.ObjectId(hex);
}

const ref = (document) => ({ _id: document._id, name: document.name });
const meta = (extra = []) => [{ k: 'seedSource', v: SEED_SOURCE }, ...extra];

function buildDocuments(database, specs) {
  const output = Object.fromEntries(
    [
      'organizations',
      'sites',
      'gates',
      'devices',
      'pairs',
      'groups',
      'things',
      'certificates',
      'tags',
    ].map((name) => [name, []]),
  );

  specs.forEach((orgSpec, orgIndex) => {
    const org = {
      _id: objectId(database, 'organizations', orgSpec.tenant),
      name: orgSpec.name,
      ticker: orgSpec.ticker,
      tenant: orgSpec.tenant,
      description: orgSpec.description,
      branding: { primaryColor: orgIndex % 2 ? '#1D4ED8' : '#0F766E' },
      schemaVersion: 1,
      _version: 1,
      status: true,
      meta: meta([
        { k: 'accountTier', v: orgIndex === 0 ? 'enterprise' : 'standard' },
      ]),
      createdBy: 'database-seed',
      updatedBy: 'database-seed',
      createdAt: now,
      updatedAt: now,
    };
    output.organizations.push(org);

    output.groups.push({
      _id: objectId(database, 'groups', `${orgSpec.tenant}:operations`),
      name: orgSpec.group,
      kind: 'access',
      include: 'auto',
      key: `${orgSpec.tenant}-operations`,
      description: `Primary access group for ${orgSpec.name}.`,
      organization: ref(org),
      meta: meta(),
      _version: 1,
      createdBy: 'database-seed',
      updatedBy: 'database-seed',
      createdAt: now,
      updatedAt: now,
    });

    orgSpec.sites.forEach((siteSpec, siteIndex) => {
      const siteKey = `${orgSpec.tenant}:${siteSpec.name}`;
      const tag = {
        _id: objectId(database, 'tags', siteSpec.category),
        label: siteSpec.category,
        type: 'category',
        parent: 'site',
        createdAt: now,
        updatedAt: now,
      };
      if (!output.tags.some((item) => item._id.equals(tag._id))) {
        output.tags.push(tag);
      }
      const site = {
        _id: objectId(database, 'sites', siteKey),
        name: siteSpec.name,
        alternateName:
          siteIndex === 0 ? `${orgSpec.ticker} Main Campus` : undefined,
        description: `${siteSpec.category.replace('-', ' ')} facility operated by ${orgSpec.name}.`,
        organization: ref(org),
        tags: [{ _id: tag._id, label: tag.label, type: tag.type }],
        status: true,
        visitorEnable: siteSpec.category !== 'cold-storage',
        irongateIntegration: true,
        signinAppIntegration: siteSpec.category !== 'logistics',
        consolidate_check_in: true,
        timezone: siteSpec.timezone,
        automaticEmergencyShutOffOverride: siteIndex % 2 === 0,
        automaticEmergencyShutOffTime: 60 + siteIndex * 30,
        automaticQrGenerate: true,
        checkisSignInBlocked: false,
        triggerEvacFromVanguard: true,
        triggerEvacFromIrongate: true,
        hammertech_legibleKey_customfield: false,
        schemaVersion: 1,
        _version: 1,
        meta: meta(),
        createdBy: 'database-seed',
        updatedBy: 'database-seed',
        createdAt: now,
        updatedAt: now,
      };
      output.sites.push(site);

      siteSpec.gates.forEach((gateName, gateIndex) => {
        const gateKey = `${siteKey}:${gateName}`;
        const gate = {
          _id: objectId(database, 'gates', gateKey),
          name: gateName,
          description: `Controlled entry and exit point at ${siteSpec.name}.`,
          organization: ref(org),
          site: ref(site),
          status: !(orgIndex === 2 && siteIndex === 0 && gateIndex === 1),
          integration: true,
          parentStatus: true,
          schemaVersion: 1,
          _version: 1,
          meta: meta(),
          createdBy: 'database-seed',
          updatedBy: 'database-seed',
          createdAt: now,
          updatedAt: now,
        };
        output.gates.push(gate);

        const pairId = objectId(database, 'pairs', gateKey);
        const devices = ['Entry', 'Exit'].map((direction, directionIndex) => {
          const deviceKey = `${gateKey}:${direction.toLowerCase()}`;
          const serial = `${orgSpec.ticker}-${String(siteIndex + 1).padStart(2, '0')}-${String(gateIndex + 1).padStart(2, '0')}-${directionIndex + 1}`;
          return {
            _id: objectId(database, 'devices', deviceKey),
            name: `${gateName} ${direction} Reader`,
            kind: 'reader',
            brand: orgIndex % 2 === 0 ? 'HID' : 'Mercury',
            serialNo: serial,
            organization: ref(org),
            paired: [{ _id: pairId, name: `${gateName} Access Pair` }],
            status: gate.status,
            supportedAccessTypes: ['card', 'mobile'],
            accessControllerIp: `10.${20 + orgIndex}.${10 + siteIndex}.${20 + gateIndex * 2 + directionIndex}`,
            doorProfile:
              siteSpec.category === 'healthcare'
                ? 'clinical-24x7'
                : 'standard-access',
            thingName: `${orgSpec.tenant}-${serial.toLowerCase()}`,
            schemaVersion: 1,
            _version: 1,
            meta: meta([
              { k: 'firmware', v: `5.${orgIndex}.${gateIndex + 1}` },
            ]),
            createdBy: 'database-seed',
            updatedBy: 'database-seed',
            createdAt: now,
            updatedAt: now,
          };
        });
        output.devices.push(...devices);

        output.pairs.push({
          _id: pairId,
          name: `${gateName} Access Pair`,
          organization: ref(org),
          site: ref(site),
          gate: ref(gate),
          entry: ref(devices[0]),
          exit: ref(devices[1]),
          device: ref(devices[0]),
          entryLabel: `${gateName} In`,
          exitLabel: `${gateName} Out`,
          ACL: [{ role: 'staff' }, { role: 'contractor' }],
          systemACL: [{ role: 'administrator' }],
          active: gate.status,
          parentStatus: true,
          skipSync: false,
          legacy: false,
          doorProfile: devices[0].doorProfile,
          rpiClientId: `rpi-${pairId.toHexString().slice(-8)}`,
          ovpnRef: `ovpn-${pairId.toHexString().slice(-10)}`,
          _version: 1,
          meta: meta(),
          createdBy: 'database-seed',
          updatedBy: 'database-seed',
          createdAt: now,
          updatedAt: now,
        });

        devices.forEach((device) => {
          const thing = {
            _id: objectId(database, 'things', device.thingName),
            name: device.thingName,
            batchCode: `BATCH-${device.serialNo}`,
            serialNo: device.serialNo,
            status: device.status ? 'ACTIVE' : 'INACTIVE',
            attributes: [{ key: 'model', value: 'SecureReader X2' }],
            _version: 1,
            meta: meta(),
            createdBy: 'database-seed',
            updatedBy: 'database-seed',
            createdAt: now,
            updatedAt: now,
          };
          output.things.push(thing);
          output.certificates.push({
            _id: objectId(database, 'certificates', device.thingName),
            name: `cert-${device.thingName}`,
            status: device.status ? 'ACTIVE' : 'REVOKED',
            thing: ref(thing),
            certificateArn: `arn:aws:iot:seed:certificate/${thing._id.toHexString()}`,
            _version: 1,
            meta: meta(),
            createdBy: 'database-seed',
            updatedBy: 'database-seed',
            createdAt: now,
            updatedAt: now,
          });
        });
      });
    });
  });
  return output;
}

async function seedDatabase(client, database, specs) {
  const db = client.db(database);
  const documents = buildDocuments(database, specs);
  const summary = {};
  for (const [collectionName, records] of Object.entries(documents)) {
    if (records.length === 0) continue;
    const result = await db.collection(collectionName).bulkWrite(
      records.map((document) => ({
        replaceOne: {
          filter: { _id: document._id },
          replacement: document,
          upsert: true,
        },
      })),
      { ordered: true },
    );
    summary[collectionName] = {
      records: records.length,
      inserted: result.upsertedCount,
      updated: result.modifiedCount,
      unchanged: result.matchedCount - result.modifiedCount,
    };
  }
  return summary;
}

const client = new mongoose.mongo.MongoClient(URI, {
  serverSelectionTimeoutMS: 10_000,
});

try {
  await client.connect();
  for (const [database, specs] of Object.entries(databaseSpecs)) {
    const summary = await seedDatabase(client, database, specs);
    console.log(`${database}: ${JSON.stringify(summary)}`);
  }
} finally {
  await client.close();
}
