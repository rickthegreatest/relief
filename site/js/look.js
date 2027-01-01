/* Before the first paint, so that the page never flashes: what you chose here, or else what your computer prefers. */
(() => { let l; try { l = JSON.parse(localStorage.getItem('well-spotted:look')); } catch { /* private window */ } document.documentElement.dataset.look = l === 'day' || l === 'night' ? l : matchMedia('(prefers-color-scheme: light)').matches ? 'day' : 'night'; })();
