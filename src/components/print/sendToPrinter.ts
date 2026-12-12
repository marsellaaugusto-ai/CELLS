import { PAPER_CSS } from '../../print/render';
import type { Setup } from '../../print/setup';

// Printing from the page itself (not a pop-up or a frame, which an embedded app may not be allowed
// to print): the pages go into a block that only exists while printing, a rule names the paper,
// and everything else is hidden on paper. "Guardar como PDF" in the print window makes the PDF.

export function sendToPrinter(pages: string[], setup: Setup, title: string) {
  document.querySelector('.pp-print-root')?.remove();
  document.getElementById('pp-print-style')?.remove();
  const root = document.createElement('div');
  root.className = 'pp-print-root';
  root.innerHTML = pages.join('');
  const style = document.createElement('style');
  style.id = 'pp-print-style';
  style.textContent = `
@page { size: ${setup.paper.css} ${setup.landscape ? 'landscape' : 'portrait'}; margin: 0; }
.pp-print-root { display: none; }
@media print {
  html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; height: auto !important; overflow: visible !important; }
  body.printing-sheet > :not(.pp-print-root) { display: none !important; }
  body.printing-sheet > .pp-print-root { display: block; }
  .pp-print-root * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .pp-print-root .pp-page { break-after: page; page-break-after: always; }
  .pp-print-root .pp-page:last-child { break-after: auto; page-break-after: auto; }
}
${PAPER_CSS.replace(/\.pp-/g, '.pp-print-root .pp-')}`;
  document.head.appendChild(style);
  document.body.appendChild(root);
  document.body.classList.add('printing-sheet');
  const was = document.title;
  document.title = title; // the PDF's suggested file name
  let done = false;
  const cleanup = () => {
    if (done) return;
    done = true;
    document.body.classList.remove('printing-sheet');
    root.remove();
    style.remove();
    document.title = was;
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  // Some browsers don't send afterprint; the print window is modal, so this runs after it closes.
  setTimeout(cleanup, 1000);
}
