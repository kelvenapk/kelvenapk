# Política de segurança

## Comunicação de vulnerabilidades

Reporte problemas em particular pelo [Instagram criativo](https://www.instagram.com/_kelvenapk/). Descreva o comportamento, a página afetada e os passos mínimos para reprodução. Não publique credenciais, dados pessoais ou detalhes que permitam abuso. Se o recurso estiver habilitado no GitHub, utilize também **Security → Report a vulnerability**.

## Escopo e limites

O portfólio é estático, sem autenticação, formulários, banco de dados ou chaves de API. As três páginas utilizam CSP que permite apenas JavaScript da própria origem, bloqueio de manipuladores de eventos inline, restrição de recursos externos e política no-referrer. A página de privacidade usa apenas JavaScript local para animações e navegação, sem carregar widgets externos. A página 404 não executa JavaScript. Os atributos de estilo dinâmicos são permitidos para preservar as animações; as folhas de estilo são locais. O build verifica a lista exata de origens permitidas pela CSP e os testes monitoram violações. Após a publicação, a checagem confirma HSTS, CSP e a política de referência nas páginas públicas. A CSP não protege contra um comprometimento do repositório ou da hospedagem.

Não realize testes de carga, negação de serviço, engenharia social ou acesso a dados de terceiros. Proteções de servidor, como frame-ancestors, X-Frame-Options e políticas de rate limiting configuráveis, não são controladas pelo HTML no GitHub Pages.
