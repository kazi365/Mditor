import en from "./en.json";
import zhCN from "./zh-CN.json";
import type { LanguageCode } from "../services/types";

const dictionaries = {
  "zh-CN": zhCN,
  en,
} as const;

export type MessageKey = keyof typeof en;

export function t(language: LanguageCode, key: MessageKey): string {
  return dictionaries[language][key] ?? dictionaries.en[key] ?? key;
}
