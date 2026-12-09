export function useBuildUpdateAvailable() {
  return useState<boolean>('build-update-available', () => false)
}
