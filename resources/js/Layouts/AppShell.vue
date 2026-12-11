<template>
  <div class="min-h-screen bg-canvas text-ink">
    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3">
      <slot name="brand" />
      <div class="flex items-center gap-2">
        <slot name="actions" />
      </div>
    </header>
    <div class="mx-auto flex max-w-7xl">
      <aside class="hidden w-56 shrink-0 border-r border-line p-4 md:block" aria-label="Secciones del catálogo">
        <slot name="sidebar" />
      </aside>
      <main class="min-w-0 flex-1 p-4 md:p-6">
        <slot />
      </main>
    </div>
    <footer class="border-t border-line bg-surface px-4 py-3 text-center text-xs text-muted">
      <slot name="footer" />
    </footer>
  </div>
</template>
