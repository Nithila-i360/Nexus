export type LiveStatusReason =
  | 'no_controller'
  | 'not_iot_controller'
  | 'no_thing_name'
  | 'no_tenant'
  | 'sign_in_required'
  | 'tunnel_not_open';

export interface GateLiveStatus {
  controllerConnected: boolean;
  reason?: LiveStatusReason;
}
