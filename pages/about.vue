<template>
  <div class="mx-auto max-w-reading py-12 px-4">
    <!-- REPLACE: Replace this entire page with your app's About content -->
    <h1 class="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
      <!-- REPLACE: Update the page title -->
      About {{ appName }}
    </h1>
    <div class="prose prose-slate mt-8">
      <!-- REPLACE: Replace all content below with your app's story, mission, and team info -->
      <p>
        This is a placeholder About page. Replace this content with your app's story,
        mission, and any other information you want visitors to know.
      </p>
      <h2>Our Mission</h2>
      <p>
        Describe what your app does and why you built it. What problem does it solve?
        Who is it for?
      </p>
      <h2>How It Works</h2>
      <p>
        Explain your app's core workflow in plain language. Help new users understand
        what they can accomplish.
      </p>
      <h2>Contact</h2>
      <p>
        Add your contact information, support email, or links to your social profiles here.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
const { appName } = useRuntimeConfig().public

// REPLACE: Update the page title and meta description
useHead({
  title: 'About',
  meta: [{ name: 'description', content: `Learn about ${appName}.` }],
})
</script>
