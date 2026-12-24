// © 2026 aiaiaiai · aiaiaiai.org
// SPDX-License-Identifier: MPL-2.0
import { readFileSync } from "node:fs";
export const authors = { eksandr: "eksandr" };
export const genres = {
  poems: "Поеми",
  prose: "Проза",
  collections: "Збірки віршів",
};
export const publishers = {
  "kyiv-syntax": {
    name: "Київський синтаксис",
    host: "ks.poetry.lol",
    aliases: [
      "kyiv_syntax.poetry.lol",
      "kyiv-syntax.poetry.lol",
      "kyiv-synantax.poetry.lol",
    ],
    links: {
      Instagram: "https://www.instagram.com/kyiv_syntax/",
      Threads: "https://www.threads.com/@kyiv_syntax",
      Telegram: "https://t.me/kyiv_syntax",
    },
  },
};
export const works = [
  {
    author: "eksandr",
    genre: "poems",
    kind: "Поема",
    slug: "1703",
    title: "1703",
    publisher: "kyiv-syntax",
    intro:
      "Костянтинові двадцять. З Києва він їде до Москви зустріти 2016 рік із мамою та сестрою. Вони про це ще не знають.",
    image: "train.webp",
    alt: "Зимовий потяг під червоним сонцем",
    prologue: readFileSync("source/1.md", "utf8").trim(),
    published: false,
  },
];
