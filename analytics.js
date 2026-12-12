// Vercel Web Analytics - Inline injection
(function() {
  // This function mimics the inject behavior from @vercel/analytics
  // For production deployment, Vercel will serve the actual analytics script
  
  if (typeof window === 'undefined') return;
  
  // Skip in development mode
  const isDev = window.location.hostname === 'localhost' || 
                window.location.hostname === '127.0.0.1' ||
                window.location.hostname.startsWith('192.168.');
  
  if (isDev && !window.location.search.includes('va-debug=1')) {
    console.log('[Vercel Analytics] Skipping in development mode');
    return;
  }
  
  // Initialize queue
  if (!window.va) {
    window.va = function() {
      (window.vaq = window.vaq || []).push(arguments);
    };
  }
  
  // The script will be automatically served by Vercel at this path once deployed
  const script = document.createElement('script');
  script.defer = true;
  script.src = '/_vercel/insights/script.js';
  
  script.onerror = function() {
    console.warn('[Vercel Analytics] Analytics script not loaded. Enable Web Analytics in your Vercel project settings.');
  };
  
  if (document.head) {
    document.head.appendChild(script);
  }
})();
