# Portfólio kelvenapk

O site usa Astro estático, TypeScript e CSS nativo. O README do perfil GitHub permanece independente.

## Desenvolvimento

Use Node.js 24 (veja `.node-version`) e npm.

```sh
npm ci
npm run dev
npm run format:write
npm run build
npx playwright install chromium
npm run validate
```

A validação inclui formatação, lint, tipagem, testes unitários, build, CSP, rotas, orçamentos de assets e testes de navegador. O CI também executa a auditoria de dependências.

## Arquitetura

- `src/pages/`: perfil, portfólio, privacidade e página 404.
- `src/layouts/`: metadados, SEO e CSP compartilhados.
- `src/components/`: elementos compartilhados, fundo, Spotify e diálogo.
- `src/scripts/`: motor WebGL/Canvas, matemática, interações e Spotify.
- `src/styles/`: estilos por página e utilitários.
- `src/data/`: dados e configurações.
- `public/`: arquivos estáticos e marcador .nojekyll.
- `scripts/`: validação do build.
- `tests/`: testes unitários e de navegador.

## Publicação

Em Settings → Pages, mantenha Source = GitHub Actions e HTTPS habilitado. O workflow valida a migração na branch e nos pull requests; somente a main publica o conteúdo de `dist/`. Não versione o build. O marcador `public/.nojekyll` é copiado para dist. Mantenha os endereços /kelvenapk/, /kelvenapk/portfolio.html e /kelvenapk/privacy.html.

O README do perfil usa `assets/meu-baner.png`. A cópia em public é usada pelo site, quando referenciada.

## Motion e mídia

Motion inicia ligado por padrão e pode ser pausado manualmente. O motor ajusta a qualidade conforme o desempenho e usa cadência reduzida quando o sistema solicita menos movimento. A aba oculta suspende animações. O Spotify mantém a última imagem válida em caso de falha e atualiza somente quando visível.

Para ativar o vídeo opcional, coloque edit.mp4 em public e configure videoUrl em src/data/site.ts. Não há vídeo no repositório atualmente.

## Segurança

O site é estático, sem autenticação, analytics ou chaves de API. A CSP permite scripts e folhas de estilo próprios, restringe imagens externas e bloqueia conexões de API. A política é validada no build e nos testes de navegador. O arquivo security.txt é informativo no caminho do projeto; a descoberta padronizada depende do domínio raiz.

As Actions são fixadas por SHA. Dependabot acompanha npm e GitHub Actions. Revise atualizações e não faça merge com falhas de CI. O GitHub Pages não permite controlar livremente cabeçalhos de resposta, WAF e rate limiting.
