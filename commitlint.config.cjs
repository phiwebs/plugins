/**
 * Conventional Commits.
 *
 * The commit type is the rule that matters: feat → minor, fix → patch,
 * BREAKING CHANGE → major. Cosmetic rules (case, trailing period, line
 * lengths, header length) are off so valid commits are not blocked for them.
 * type-enum, type-empty and subject-empty stay on.
 *
 * CI: .github/workflows/commitlint.yml  ·  Local: npx commitlint --from=origin/main
 */
module.exports = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    'subject-case': [0],
    'subject-full-stop': [0],
    'body-max-line-length': [0, 'always', Infinity],
    'footer-max-line-length': [0, 'always', Infinity],
    'header-max-length': [0],
  },
}
