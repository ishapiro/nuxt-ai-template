// A tab left open across a deploy keeps running the old bundle against the new API, and fails in
// ways that look like data bugs. Nuxt's outdated-build poll fires app:manifest:update; the next
// navigation then becomes a full page load, which fetches the new bundle.
export default defineNuxtPlugin((nuxtApp) => {
  const updateAvailable = useBuildUpdateAvailable()

  nuxtApp.hooks.hook('app:manifest:update', () => {
    updateAvailable.value = true
  })

  useRouter().beforeEach((to, from) => {
    if (!updateAvailable.value || to.fullPath === from.fullPath) return
    window.location.assign(to.fullPath)
    return false
  })
})
