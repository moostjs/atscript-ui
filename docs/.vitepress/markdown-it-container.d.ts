declare module "markdown-it-container" {
  import type { MarkdownRenderer } from "vitepress";
  /** `md.use(container, name, options)`; the package has no types of its own. */
  const container: (md: MarkdownRenderer, ...options: any[]) => void;
  export default container;
}
