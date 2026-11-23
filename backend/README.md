# Quizly API

API REST da plataforma Quizly, implementada em Java 17 com Spring Boot, JDBC e MySQL 8.0.16 ou superior.

## Iniciar localmente

Inicie o MySQL local na porta 3306. O Spring Boot lê as credenciais locais de `.env` nesta pasta; esse arquivo está ignorado pelo Git. A URL padrão aponta para o banco `quizly`, que o Connector/J pode criar automaticamente se a conta tiver permissão. No PowerShell, a partir desta pasta:

```powershell
$env:MYSQL_USERNAME = 'root'
$env:MYSQL_PASSWORD = Read-Host 'Senha do MySQL'
..\.tools\apache-maven-3.10.0\bin\mvn.cmd spring-boot:run
```

A API fica em `http://localhost:8080`. As variáveis `MYSQL_JDBC_URL`, `MYSQL_USERNAME` e `MYSQL_PASSWORD` configuram a conexão. Não armazene a senha no repositório. Para usar Maven instalado no PATH, execute `mvn spring-boot:run`.

Na primeira inicialização, a aplicação cria o schema MySQL definido em [`src/main/resources/schema-mysql.sql`](src/main/resources/schema-mysql.sql). Se o arquivo SQLite antigo `data/quizly.db` existir, o backend tenta importar os dados para MySQL uma única vez; use `QUIZ_LEGACY_DB_PATH` para definir outro caminho. O arquivo original não é removido.

O repositório e as relações entre todas as tabelas estão documentados no [mapa textual do modelo de dados](../README.md#modelo-relacional--mapa-textual), com o [diagrama do modelo MySQL](../docs/modelo-relacional-mysql.svg). Endpoints e configuração adicional ficam no manual técnico servido em `/docs/` quando a API está ativa.

## Compilar

```powershell
..\.tools\apache-maven-3.10.0\bin\mvn.cmd -DskipTests package
```
