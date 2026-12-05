declare module 'fast-formula-parser';
declare module 'katex/dist/katex.min.css?inline' { const css: string; export default css; }
declare module '*.css?inline' { const css: string; export default css; }
declare module '*/formula-dag.js' { export function render(opts: { model: unknown; el: HTMLElement }): unknown; }
