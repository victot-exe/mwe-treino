# 🏋️ MWE-TREINO

<p align="center">
  <a href="./README.md">🇺🇸 English</a> &nbsp;|&nbsp; <strong>🇧🇷 Português</strong>
</p>

Bem-vindo ao **MWE-TREINO**, um aplicativo mobile desenvolvido com **Expo** e **React Native** para ajudar você a acompanhar e gerenciar seus treinos de musculação.

O projeto é focado em simplicidade, uso 100% offline com SQLite, temas personalizáveis e integrações opcionais no Android.

---

## 📱 Sobre o App

O **MWE-TREINO** foi criado como um companheiro de academia para ajudar você a:

* Criar e gerenciar treinos personalizados e catálogo de exercícios
* Executar sessões de treino com controle de descanso, séries, repetições e cargas
* Consultar o histórico completo de treinos realizados
* Persistir todos os dados localmente para uso offline
* Sincronizar treinos opcionalmente com o **Android Health Connect (Conexão Saúde)** e fazer backup/restauração no **Google Drive**

---

## 🔗 Integrações Opcionais (Android)

Acessíveis em **Configurações → Integrações** (desativadas por padrão; exigem build nativo Android 8.0+ / APK):

### ❤️ Android Health Connect (Conexão Saúde)
* Registra automaticamente seus treinos de musculação concluídos no ecossistema de saúde do Android (sincronizando com **Samsung Health**, **Google Fit** e outros apps compatíveis).
* Permite sincronizar treinos antigos do histórico local sem duplicidade.

### ☁️ Backup e Restauração no Google Drive
* Salva e restaura um snapshot completo dos seus exercícios, treinos, histórico e tema em uma pasta privada exclusiva do app no seu Google Drive (`appDataFolder`).
* Suporta backup/restauração manual e opção de **backup automático** ao concluir cada treino.

> ⚠️ **Quer utilizar a funcionalidade do Google Drive?**
> Como a integração com o Google Drive ainda está em modo de testes no Google Cloud OAuth, **entre em contato comigo** informando seu e-mail Gmail para que eu libere sua conta na lista de usuários de teste!

---

## 🚀 Como Começar

### 1️⃣ Instale as dependências

```bash
npm install
```

### 2️⃣ Configure as variáveis de ambiente (opcional — necessário para o Google Drive)

Copie o arquivo `.example.env` para `.env` na raiz do projeto e preencha o Client ID Web OAuth do Google Cloud:

```bash
cp .example.env .env
```

### 3️⃣ Inicie a aplicação

```bash
npx expo start
```

Depois de iniciar o projeto, você pode abrir o app usando:

* 📱 **Expo Go** (testes rápidos de interface — Health Connect e Google Drive exigem build nativo)
* 🤖 **Emulador Android**
* 🍎 **Simulador iOS**
* 🧪 **Development Build / APK** (recomendado para suporte completo)

---

## 📦 Gerando o APK via Docker (Build Local)

Você pode compilar o arquivo instalável `.apk` do Android diretamente na sua máquina sem precisar configurar o Android SDK ou Java manualmente, utilizando o **Docker**.

### 📋 Pré-requisitos
* [Docker Desktop](https://www.docker.com/products/docker-desktop/) (ou Docker Engine + Compose) instalado e em execução.

### ⚙️ Como compilar

#### Opção 1: Via Script PowerShell (Recomendado no Windows)
```powershell
.\build-apk-docker.ps1
```

#### Opção 2: Via Docker Compose
```bash
docker compose up --build
```

#### Opção 3: Via Docker CLI (Manual)
1. Construa a imagem do builder:
```bash
docker build -t mwe-android-builder .
```
2. Execute o container montando a pasta do projeto:
```bash
# PowerShell (Windows)
docker run --rm -v "${PWD}:/app" mwe-android-builder

# Bash / Linux / macOS
docker run --rm -v "$(pwd):/app" mwe-android-builder
```

> 💡 **Resultado:** O instalável final será gerado automaticamente na raiz do projeto com o nome `mwe-treino.apk`.

---

## 🛠️ Tecnologias

* **Expo** e **Expo Router**
* **React Native**
* **TypeScript**
* **Redux Toolkit**
* **SQLite (`expo-sqlite`)** — persistência local offline
* **Android Health Connect (`react-native-health-connect`)**
* **Google Sign-In & Drive API v3 (`@react-native-google-signin/google-signin`)**

---

## 📌 Roadmap

* [x] Fluxo de execução de sessão de treino
* [x] Histórico de treinos
* [x] Integração com Android Health Connect
* [x] Backup e restauração no Google Drive
* [ ] Melhorias de UI/UX
* [ ] Otimizações de performance e refatoração

---

## 📄 Licença

Este projeto é para estudo e uso pessoal.

Fique à vontade para explorar, testar e contribuir 🚀
