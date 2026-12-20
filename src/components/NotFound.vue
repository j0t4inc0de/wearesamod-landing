<template>
  <div class="min-h-screen bg-brand-dark text-white flex flex-col justify-between px-6 py-10 relative overflow-hidden">
    <div class="glow-orb w-[320px] h-[320px] bg-brand-primary -top-24 -left-24 opacity-30"></div>
    <div class="glow-orb w-[280px] h-[280px] bg-brand-accent -bottom-24 -right-24 opacity-25"></div>

    <header class="max-w-5xl w-full mx-auto relative z-10">
      <a href="/" class="inline-flex items-center gap-2">
        <span class="text-xl font-extrabold tracking-tight text-white">
          we are <span class="bg-gradient-to-r from-brand-primary to-brand-accent bg-clip-text text-transparent">samod</span>
        </span>
        <span class="w-2 h-2 rounded-full bg-[#8b5cf6]"></span>
      </a>
    </header>

    <main class="max-w-2xl w-full mx-auto text-center py-16 relative z-10">
      <span class="inline-block px-3.5 py-1 rounded-full text-xs font-semibold tracking-wider uppercase border border-brand-border bg-brand-darker/70 text-violet-300 mb-6">
        Error 404
      </span>
      <h1 class="text-4xl sm:text-6xl font-extrabold tracking-tight text-white mb-4">
        Ruta no encontrada
      </h1>
      <p class="text-brand-muted text-base sm:text-lg max-w-lg mx-auto mb-10 leading-relaxed">
        La página que buscas no existe o fue movida. Puedes volver al inicio o ir directamente a Pago Fácil.
      </p>

      <div class="flex flex-col sm:flex-row items-center justify-center gap-4">
        <a
          href="/"
          class="w-full sm:w-auto px-7 py-3.5 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-brand-primary to-brand-accent hover:opacity-95 transition-opacity"
        >
          Volver al inicio
        </a>
        <a
          href="/pago-facil"
          class="w-full sm:w-auto px-7 py-3.5 rounded-xl text-sm font-semibold text-violet-200 border border-brand-border bg-brand-darker/70 hover:text-white hover:border-brand-primary/50 transition-colors"
        >
          Ir a Pago Fácil
        </a>
      </div>
    </main>

    <footer class="max-w-5xl w-full mx-auto text-center text-xs text-brand-muted relative z-10">
      © 2026 We Are Samod. Todos los derechos reservados.
    </footer>
  </div>
</template>
