<template>
  <div class="flex min-h-screen flex-col bg-slate-50 font-sans text-slate-800 overflow-x-hidden">
    <AppNav />
    <main class="mx-auto w-full max-w-[1400px] flex-1 px-4 py-4 sm:px-6 lg:px-8">
      <slot />
    </main>
    <AppFooter />
  </div>
</template>
