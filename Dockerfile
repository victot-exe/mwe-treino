# Imagem Base: Ubuntu Linux com OpenJDK 17 pré-instalado
FROM eclipse-temurin:17-jdk-jammy

# Define variáveis de ambiente
ENV ANDROID_HOME=/opt/android-sdk
ENV ANDROID_SDK_ROOT=/opt/android-sdk
ENV PATH=$PATH:$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/build-tools/37.0.0
ENV DEBIAN_FRONTEND=noninteractive

# Instala dependências básicas do Linux
RUN apt-get update && apt-get install -y \
    curl \
    unzip \
    git \
    build-essential \
    && rm -rf /var/lib/apt/lists/*

# Instala o Node.js 24 LTS e npm
RUN curl -fsSL https://deb.nodesource.com/setup_24.x | bash - \
    && apt-get install -y nodejs \
    && npm install -g eas-cli

# Cria pasta e baixa o Android Command Line Tools oficial
RUN mkdir -p /opt/android-sdk/cmdline-tools \
    && curl -o /tmp/cmdline-tools.zip https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip \
    && unzip /tmp/cmdline-tools.zip -d /opt/android-sdk/cmdline-tools \
    && mv /opt/android-sdk/cmdline-tools/cmdline-tools /opt/android-sdk/cmdline-tools/latest \
    && rm /tmp/cmdline-tools.zip

# Aceita licenças e instala Android SDK (compileSdk 37, targetSdk 36), Build Tools 37.0.0, NDK e CMake
RUN yes | sdkmanager --licenses \
    && sdkmanager \
      "platform-tools" \
      "platforms;android-37.0" \
      "platforms;android-36" \
      "build-tools;37.0.0" \
      "ndk;27.1.12297006" \
      "cmake;3.22.1" \
    && ln -sfn $ANDROID_HOME/platforms/android-37.0 $ANDROID_HOME/platforms/android-37

# Cria diretório de trabalho
WORKDIR /app

# Força IPv4 na JVM para evitar erro de rede em containers Docker sem IPv6
ENV JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true"

# Comando padrão ao iniciar o container: compilar o APK via EAS Local
CMD ["npx", "eas-cli", "build", "-p", "android", "--profile", "preview", "--local", "--output=/app/mwe-treino.apk"]
