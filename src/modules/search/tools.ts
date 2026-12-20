import "server-only";

import { type ToolSet, tool } from "ai";
import Exa from "exa-js";
import * as z from "zod";
import { env } from "@/env";

let exaSingleton: Exa | null = null;

function getExaClient(): Exa {
  if (!env.EXA_API_KEY) {
    throw new Error("EXA_API_KEY is not configured");
  }
  if (!exaSingleton) {
    exaSingleton = new Exa(env.EXA_API_KEY);
  }
  return exaSingleton;
}

const searchCategorySchema = z.enum([
  "company",
  "publication",
  "news",
  "personal site",
  "financial report",
  "people",
]);

export function isWebSearchEnabled(): boolean {
  return Boolean(env.EXA_API_KEY);
}

export function createWebSearchTools(): ToolSet {
  if (!isWebSearchEnabled()) {
    return {};
  }

  return {
    webSearch: tool({
      description:
        "Search the live web using Exa semantic search for up-to-date information, documentation, news, research, or fact verification. Returns titles, URLs, highlights, and page text excerpts.",
      inputSchema: z.object({
        query: z
          .string()
          .min(1)
          .max(500)
          .describe("Natural language or keyword search query."),
        numResults: z
          .number()
          .int()
          .min(1)
          .max(8)
          .default(5)
          .describe("Maximum number of search results to return."),
        category: searchCategorySchema
          .optional()
          .describe(
            "Optional category filter when targeting a specific source type.",
          ),
      }),
      execute: async ({ query, numResults, category }) => {
        try {
          const exa = getExaClient();
          const response = await exa.search(query, {
            type: "auto",
            numResults,
            ...(category ? { category } : {}),
            contents: {
              text: { maxCharacters: 1500 },
              highlights: { maxCharacters: 400 },
            },
          });

          return {
            query,
            count: response.results.length,
            results: response.results.map((item) => ({
              title: item.title ?? item.url,
              url: item.url,
              publishedDate: item.publishedDate ?? null,
              author: item.author ?? null,
              highlights: item.highlights ?? [],
              text: item.text ?? "",
            })),
          };
        } catch (error) {
          console.error("Exa webSearch failed:", error);
          return {
            query,
            count: 0,
            results: [],
            error:
              error instanceof Error
                ? error.message
                : "Web search failed unexpectedly.",
          };
        }
      },
    }),

    getWebPageContents: tool({
      description:
        "Fetch and read the clean text contents and key highlights of one or more specific web page URLs using Exa. Use when the user shares a link or when you need deeper content from a search result URL.",
      inputSchema: z.object({
        urls: z
          .array(z.url())
          .min(1)
          .max(5)
          .describe("One to five web page URLs to read."),
        maxCharacters: z
          .number()
          .int()
          .min(500)
          .max(8000)
          .default(3000)
          .describe("Maximum characters of page text to return per URL."),
      }),
      execute: async ({ urls, maxCharacters }) => {
        try {
          const exa = getExaClient();
          const response = await exa.getContents(urls, {
            text: { maxCharacters },
            highlights: { maxCharacters: 500 },
          });

          return {
            count: response.results.length,
            pages: response.results.map((item) => ({
              title: item.title ?? item.url,
              url: item.url,
              publishedDate: item.publishedDate ?? null,
              author: item.author ?? null,
              highlights: item.highlights ?? [],
              text: item.text ?? "",
            })),
          };
        } catch (error) {
          console.error("Exa getWebPageContents failed:", error);
          return {
            urls,
            count: 0,
            pages: [],
            error:
              error instanceof Error
                ? error.message
                : "Failed to fetch web page contents.",
          };
        }
      },
    }),
  };
}
