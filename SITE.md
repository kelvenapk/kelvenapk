# Portfólio kelvenapk

Os três HTMLs são independentes, sem build ou dependências JavaScript externas. O CSS e JavaScript ficam incorporados. O vídeo opcional deve ficar em `site/edit.mp4`.

## Publicação

Copie o conteúdo deste pacote, incluindo o novo `README.md`, a pasta `site/`, `.github/workflows/pages.yml`, `SITE.md` e `SECURITY.md`, para o repositório `kelvenapk/kelvenapk`, branch `main`. Se já existir um workflow Pages, substitua ou desative o anterior para evitar concorrência. Em Settings → Pages → Source, selecione GitHub Actions. Execute o workflow em Actions → Deploy GitHub Pages → Run workflow se o deploy não começar automaticamente. Ative Enforce HTTPS. O workflow publica apenas `site/`, sem `/site/` na URL final. Endereço esperado: https://kelvenapk.github.io/kelvenapk/.

Preserve a pasta `assets/` do repositório existente: o README utiliza `assets/meu-baner.png`. O vídeo `site/edit.mp4` é opcional e não acompanha este pacote.

## Integrações

Spotify: mesmo widget público do README do perfil, sem token no navegador. Atualização de imagem a cada 90 segundos apenas quando visível; dados podem estar em cache ou indisponíveis. Ícones: Skill Icons; conquista Pull Shark ×2: registro público em 1/12/2026, não sincronizado automaticamente. Atualize o selo se a conquista mudar. O texto da stack permanece legível se imagens externas falharem. A política de privacidade explica as requisições externas.

## Segurança

CSP com hash SHA-256 dos scripts, allowlist de imagens por página, sem conexões de API externas, sem código de terceiros. Após editar qualquer script, recalcule o hash exato incluindo espaços e novas linhas. Ative 2FA, revisão de alterações na branch, Secret Scanning e Push Protection quando disponíveis. Não inclua credenciais em `site/`. As ações oficiais estão fixadas por SHA; mantenha-os atualizados após revisão. GitHub Pages não permite configurar livremente cabeçalhos HTTP, WAF ou rate limiting. A política é um modelo informativo e deve ser revisada se o tratamento de dados mudar.

## Compatibilidade com publicação pela raiz

A pasta `site/` continua sendo a fonte principal. Os arquivos `index.html`, `portfolio.html` e `privacy.html` na raiz são cópias de compatibilidade para evitar que o deploy legado publique o README como página inicial. Ao editar um HTML, copie-o também para a raiz antes do commit. Se utilizar o vídeo opcional e precisar de compatibilidade com publicação pela raiz, copie também `site/edit.mp4` para `edit.mp4`. O workflow personalizado continua publicando exclusivamente `site/`. A configuração recomendada continua sendo Settings → Pages → Source → GitHub Actions. O arquivo `.nojekyll` evita processamento desnecessário por Jekyll quando a raiz é publicada.

## Performance e manutenção

O motor ajusta a qualidade de WebGL e Canvas conforme o desempenho. O Motion inicia ligado por padrão, inclusive com a preferência de movimento reduzido do sistema; nesse caso, o fundo usa até 30 FPS e as transições CSS continuam reduzidas. O botão permite pausar todo o movimento. O Spotify mantém a última imagem válida se a atualização falhar e pausa o agendamento quando a seção ou a aba não está visível. O vídeo opcional é solicitado somente perto da seção de edits. Na ausência do arquivo, `CONFIG.videoUrl` fica `null` para evitar 404. Para ativar o vídeo, adicione `site/edit.mp4` e sua cópia na raiz, altere `videoUrl` para `'./edit.mp4'` nos dois portfólios, recalcule seus hashes CSP e sincronize as cópias.

Antes do deploy, `.github/scripts/validate-site.py` verifica as cópias da raiz, os hashes CSP, a sintaxe JavaScript, os links e o sitemap. Para atualizar, copie também `404.html`, `sitemap.xml` e `security.txt` se forem modificados. As Actions estão fixadas por SHA; revise e atualize esses SHAs periodicamente. O sitemap está em https://kelvenapk.github.io/kelvenapk/sitemap.xml. O `security.txt` é informativo no caminho do projeto; a descoberta padronizada depende do domínio raiz. Não há `robots.txt` específico para o projeto, pois ele é interpretado na raiz do domínio.

## Marcador de publicação

Mantenha `.nojekyll` vazio na raiz e em `site/`. O artefato inclui arquivos ocultos para carregar esse marcador, e o validador rejeita outros caminhos ocultos e links simbólicos em `site/`. Nenhum processamento Jekyll é necessário para este site estático.
