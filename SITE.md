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

Em Settings → Pages, mantenha Source = GitHub Actions e HTTPS habilitado. O workflow valida os pull requests e os pushes na main; somente a main publica o conteúdo de `dist/`. Não versione o build. O marcador `public/.nojekyll` é copiado para dist. Mantenha os endereços /kelvenapk/, /kelvenapk/portfolio.html e /kelvenapk/privacy.html.

O README do perfil usa `assets/meu-baner.png`. O banner é exclusivo do perfil GitHub e não precisa ser duplicado na pasta publicada.

## Motion e mídia

Motion inicia ligado por padrão e pode ser pausado manualmente. O motor ajusta a qualidade conforme o desempenho e usa cadência reduzida quando o sistema solicita menos movimento. A aba oculta suspende animações. O Spotify mantém a última imagem válida em caso de falha e atualiza somente quando visível.

Para ativar o vídeo opcional, coloque edit.mp4 em public e configure videoUrl em src/data/site.ts. Não há vídeo no repositório atualmente.

## Segurança

O site é estático, sem autenticação, analytics ou chaves de API. A CSP permite scripts e folhas de estilo próprios, restringe imagens externas e bloqueia conexões de API. A política é validada no build e nos testes de navegador. O arquivo security.txt é informativo no caminho do projeto; a descoberta padronizada depende do domínio raiz.

As Actions são fixadas por SHA. Dependabot acompanha npm e GitHub Actions. Revise atualizações e não faça merge com falhas de CI. O GitHub Pages não permite controlar livremente cabeçalhos de resposta, WAF e rate limiting.

## Fluxo de manutenção

1. Crie uma branch a partir da main atualizada.
2. Faça alterações em src, public, scripts ou tests.
3. Execute a validação local e abra um pull request.
4. Revise o resultado do CI e use squash merge quando apropriado.
5. Confira o deploy e a checagem dos endereços públicos na etapa smoke.

O build rejeita arquivos ocultos inesperados e links simbólicos. Após a publicação, a checagem smoke confirma as três páginas públicas, suas URLs canônicas, seus assets locais e a presença da política CSP. Ela não mede FPS, bateria ou equivalência visual.

Em caso de regressão, reverta o commit responsável por um novo pull request. Mantenha GitHub Actions como origem do Pages.

A página de privacidade compartilha o motor WebGL/Canvas dos portfólios, com controle Motion, progresso de leitura e navegação por seção. Seu script é independente do Spotify e não solicita serviços externos.

## Revisão contínua

O CI também roda semanalmente, sem publicar novamente. Os testes rejeitam resultados instáveis após tentativas, verificam o fallback do Spotify e confirmam que a privacidade não faz requisições externas. A CSP é comparada por diretivas completas e os scripts devem existir no build local. Os limites totais do build são 35 KB de JavaScript e 100 KB de CSS, antes da compressão de transporte. O Linguist identifica as extensões reais de código; arquivos gerados não entram na estatística.

## Desempenho mobile

O motor mantém a mesma paleta, fórmulas, cadência e qualidade adaptativa. A geometria não é reconstruída em eventos de resize sem mudança real de dimensões, DPR ou qualidade. O WebGL recebe coordenadas diretamente em um Float32Array, sem manter os pontos do Canvas em memória. Os indicadores de navegação evitam escritas DOM redundantes. Nenhuma alteração de layout, CSS ou componentes visuais é necessária. Os testes em dispositivos emulados verificam comportamento, não ganhos físicos de FPS, temperatura ou bateria.
