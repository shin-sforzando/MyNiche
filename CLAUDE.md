# Development Guidelines

- 応答は日本語、ただし、ソースコード内のすべてのコメントおよびログ出力はアメリカ英語で統一する
- コメントは「何（What）」や「どのように（How）」ではなく、「なぜ（Why）」「なぜそうではないのか（Why Not）」を記述する
- LinterやFormatterの警告を無視しない

## Git

- `main` ブランチでの作業は原則禁止
- ブランチ名はIssue番号を元にした0埋め4桁をprefixとした `0001_<Issueタイトルのアッパーキャメルケース>` のように命名
- コミットにはスペル辞書（`.vscode/settings.json`, `codebook.toml`）の修正も含める
- コミットメッセージは `.czrc`（cz-emoji）の規約に従う
  - 形式は `<type>: <:code:> <subject>`（例: `feat: :sparkles: add ...`）。type と絵文字コードの組み合わせは `.czrc` の `code` をそのまま使い、scope は付けない
  - subject は英語、小文字始まり、72文字以内
  - lefthook の `commit-msg` hook（`scripts/commit-msg-lint.mjs`）が検査する唯一の関門なので、`--no-verify` で回避しない
