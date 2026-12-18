// Resolution fallback for source distributions without the generated sibling .js file.
export const eventAliases = Object.freeze({ upgrade_click: 'cta_click', paywall_view: 'paywall_shown' });
let installed = false;
export function installShipsiteFunnel(track, mayReport = () => true) {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const props = element => {
    const card = element.closest('[data-shipsite-paywall]') || element;
    const link = element.closest('[data-shipsite-cta]') || card.querySelector('[data-shipsite-cta]') || element;
    const where = link.dataset.shipsiteMoment || card.dataset.shipsitePaywall || 'page';
    return {where, moment: where, offer: link.dataset.shipsiteOffer || card.dataset.shipsiteOffer || '', tier: link.dataset.product || '', variant: card.dataset.variant || '', experiment: card.dataset.experiment || ''};
  };
  document.addEventListener('click', e => {
    const link = e.target.closest?.('[data-shipsite-cta]');
    if (link && mayReport() && !link.matches(':disabled,[aria-disabled=true]')) track('cta_click', props(link));
  }, true);
  const seen = new WeakSet();
  const watch = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting && mayReport() && !seen.has(entry.target)) {
      seen.add(entry.target);
      watch.unobserve(entry.target);
      track('paywall_shown', props(entry.target));
    }
  });
  const scan = () => document.querySelectorAll('[data-shipsite-paywall]').forEach(el => { if (!seen.has(el)) watch.observe(el); });
  new MutationObserver(scan).observe(document.body,{childList:true,subtree:true});
  scan();
}
