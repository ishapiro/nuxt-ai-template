<template>
  <div class="mx-auto max-w-5xl px-4 py-8 sm:px-6">
    <h1 class="mb-1 text-2xl font-bold text-slate-800">Admin</h1>
    <p class="mb-6 text-sm text-slate-500">Manage accounts and keep an eye on the app.</p>

    <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <NuxtLink
        v-for="card in CARDS"
        :key="card.to"
        :to="card.to"
        :data-test="`admin-card-${card.key}`"
        class="block min-h-[44px] touch-manipulation rounded-xl border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-300 hover:shadow"
      >
        <h2 class="text-base font-semibold text-slate-900">{{ card.title }}</h2>
        <p class="mt-1 text-sm text-slate-600">{{ card.description }}</p>
      </NuxtLink>
    </div>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ middleware: ['auth', 'admin'] })
useHead({ title: 'Admin' })

// REPLACE/extend: add a card for each admin page your app adds.
const CARDS = [
  { key: 'users', to: '/admin/users', title: 'Users', description: 'Find, add, disable or delete accounts; change roles; reset passwords.' },
  { key: 'errors', to: '/admin/errors', title: 'Error log', description: 'Server errors and failed email sends, newest first.' },
  { key: 'database', to: '/admin/database', title: 'Database performance', description: 'Storage, query volume, scanning queries and index health for D1.' },
]
</script>
