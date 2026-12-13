export function workerMode(
  configuredValue: string | undefined,
  deploymentId: string | undefined,
  localDefault: string,
) {
  return configuredValue ?? (deploymentId ? undefined : localDefault)
}
