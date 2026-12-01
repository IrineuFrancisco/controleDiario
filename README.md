# Diário de Classe SENAI-SP — Controle de Frequência e Conteúdos (2027)

Sistema web **100% local e protegido** (sem nuvem) para controle de frequência, carga horária e planejamento de conteúdos das turmas **DEV01** (Qua/Sex) e **DEV02** (Ter/Qui) em **Osvaldo Cruz – SP**.

## Recursos principais
- **Banco de dados local embutido (SQLite)**: todos os dados ficam gravados em `data/diario.db` dentro da pasta do projeto usando `node:sqlite` nativo do Node.js 22+.
- **Acesso restrito aos instrutores**: login validado no servidor com senhas em hash `scrypt` + salt, cookie `HttpOnly; SameSite=Strict` (expira em 8h), proteção contra força bruta (5 tentativas / 10 min) e filtro opcional por IP (`ALLOWED_IPS`).
- **Matriz Curricular SENAI-SP 2027 (1.200h / 300h por semestre)**:
  - **DEV01 — 1º Sem:** `LOPAL` (75h), `ARI` (75h), `LER` (60h), `SOP` (90h)
  - **DEV01 — 2º Sem:** `LIMA` (75h), `BCD` (75h), `PBE1` (105h), `PSOF1` (45h)
  - **DEV02 — 1º Sem:** `PBE2` (120h), `PEND` (75h), `PPDM` (60h), `PSOF2` (45h)
  - **DEV02 — 2º Sem:** `PEND` (75h), `ITCOI` (75h), `PPDM` (60h), `TSOF` (45h), `PSOF3` (45h)
- **Calendário Letivo 2027 automático**: gera as 20 semanas por semestre marcando feriados nacionais, estaduais (SP) e municipais de Osvaldo Cruz – SP.
- **Backup e Exportação CSV**: botão **Backup DB** (apenas para instrutor autenticado) e exportação CSV compatível com Excel.

## Acesso inicial dos instrutores
Na primeira inicialização, o servidor cria automaticamente os usuários:
- `wagner.sabor@sp.senai.br` — senha inicial: `senai2027`
- `irineu.souza@sp.senai.br` — senha inicial: `senai2027`

> Ao entrar pela primeira vez, clique em **Alterar senha agora** (ou no botão **Senha** no topo) para definir sua senha pessoal.

## Como executar no servidor local

Requer **Node.js 22+**.

```bash
npm install
npm start
```

O servidor sobe em `http://localhost:3001` e no IP de rede local exibido no terminal (ex.: `http://10.111.3.17:3001`).

### Restringir acesso apenas aos computadores dos instrutores
1. **Filtro de IPs no próprio servidor** (camada de aplicação):
   ```powershell
   $env:ALLOWED_IPS="10.111.3.17,10.111.3.25"
   npm run server
   ```
   *(Substitua pelos IPs fixos dos computadores dos instrutores. `127.0.0.1` sempre permanece liberado.)*
2. **Firewall do Windows no servidor** (camada de rede): criar regra de entrada na porta `3001` permitindo apenas os IPs/sub-rede dos instrutores e bloqueando a rede de alunos.
3. **HTTPS interno (opcional recomendado)**: colocar Caddy ou Nginx na frente da porta `3001` com certificado local para criptografar o tráfego na rede interna.

## Onde ficam os dados e backup
- Todos os registros (usuários, alunos, aulas, chamadas e notas) são salvos em **`data/diario.db`**.
- Mantenha a pasta `data/` com permissões restritas ao administrador/usuário do serviço.
