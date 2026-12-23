const DESTRUCTIVE_OPERATION_IDS = [
  "block-charge-auth-token",
  "block-charge-auth-token-inventory",
  "block-user",
  "bulk-block-charge-keys",
  "bulk-reboot-charge-points",
  "bulk-unblock-charge-keys",
  "clear-charging-profile",
  "create-ocpp-config",
  "create-tax-refund",
  "deactivate-charge-point",
  "export-user-data",
  "freeze-team",
  "lock-charge-point-cable",
  "post-payter-terminal-force-idle-screen",
  "post-shop-order-fail",
  "reboot-charge-point",
  "reset-charge-point",
  "restart-charge",
  "send-outreach",
  "set-charging-profile",
  "set-team-home-charge-power-override",
  "stop-charge",
  "transfer-charge-key-to-user",
  "transfer-charge-point-to-team",
  "transfer-team-ownership",
  "transfer-vehicle-ownership",
  "transferTeamOwnership",
  "unblock-charge-auth-token",
  "unblock-charge-auth-token-inventory",
  "unfreeze-team",
  "unlock-charge-point",
];

// Token exchanges are POSTs that change no data
const READ_ONLY_OPERATION_IDS = ["get-access-token-with-client-credentials", "get-access-token-with-refresh-token"];

const SAFETY_BY_METHOD = {
  get: "R",
  head: "R",
  options: "R",
  trace: "R",
  post: "M",
  put: "M",
  patch: "M",
  delete: "D",
};

export const operationSafety = (method, operationId) => {
  if (DESTRUCTIVE_OPERATION_IDS.includes(operationId)) {
    return "D";
  }
  if (READ_ONLY_OPERATION_IDS.includes(operationId)) {
    return "R";
  }
  return SAFETY_BY_METHOD[method];
};
