import type { Token } from "marked";

export type TextStats = {
  characters: number;
  words: number;
};

export type OutlineItem = {
  level: number;
  text: string;
  line: number;
  offset: number;
};

export type ParsedMarkdown = {
  tokens: Token[];
  headings: OutlineItem[];
};
