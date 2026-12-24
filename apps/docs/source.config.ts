import { rehypeCodeDefaultOptions } from "fumadocs-core/mdx-plugins";
import { defineConfig } from "fumadocs-mdx/config";
import { transformerTwoslash } from "fumadocs-twoslash";
import {
  remarkEditSource,
} from "./src/lib/mdx/editable-source";
import { remarkFrameworkContent } from "./src/lib/mdx/remark-framework-content";

export default defineConfig({
  mdxOptions: {
    // First, right after `<include>` is inlined: a shared page keeps only its framework's code.
    remarkPlugins: (plugins) => [
      remarkEditSource,
      remarkFrameworkContent,
      ...plugins,
    ],
    rehypeCodeOptions: {
      themes: {
        light: "github-light",
        dark: "github-dark",
      },
      transformers: [
        ...(rehypeCodeDefaultOptions.transformers ?? []),
        transformerTwoslash(),
      ],
    },
  },
});
