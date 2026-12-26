"use strict";

const { defineConfig, globalIgnores } = require("eslint/config");
const js = require("@eslint/js");
const globals = require("globals");
const n = require("eslint-plugin-n");
const prettier = require("eslint-config-prettier");

module.exports = defineConfig([
  globalIgnores(["node_modules/"]),
  js.configs.recommended,
  n.configs["flat/recommended-script"],
  {
    files: ["**/*.js"],
    rules: {
      "no-unused-vars": ["error", { args: "none" }],
    },
  },
  {
    // dev-only files may require devDependencies
    files: ["eslint.config.js", "test/**/*.js"],
    rules: {
      "n/no-unpublished-require": "off",
    },
  },
  {
    files: ["public/**/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: globals.browser,
    },
    rules: {
      "n/no-unsupported-features/node-builtins": "off",
    },
  },
  // turns off rules that conflict with prettier; keep last
  prettier,
]);
