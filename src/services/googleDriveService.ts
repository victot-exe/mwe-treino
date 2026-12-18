import {
  getConfiguracao,
  setConfiguracao,
} from "@/src/database/configuracaoRepository";
import {
  gerarBackupSnapshot,
  restaurarBackupSnapshot,
  RestoreBackupSummary,
} from "@/src/services/backupService";
import { Platform, TurboModuleRegistry } from "react-native";
import type {
  GoogleSignin as GoogleSigninType,
  statusCodes as StatusCodesType,
} from "@react-native-google-signin/google-signin";

export const GOOGLE_DRIVE_AUTO_BACKUP_KEY =
  "integracao_google_drive_auto_backup";
export const GOOGLE_DRIVE_LAST_BACKUP_KEY =
  "integracao_google_drive_ultimo_backup";
export const GOOGLE_DRIVE_EMAIL_KEY = "integracao_google_drive_email";

const DRIVE_APPDATA_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const BACKUP_FILE_NAME = "mwe-treino-backup.json";
const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";

const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || "";

export type GoogleDriveAvailability =
  | "available"
  | "missing_client_id"
  | "native_module_missing"
  | "unsupported_platform";

export interface DriveBackupInfo {
  id: string;
  name: string;
  modifiedTime: string;
  size: number;
}

export interface GoogleDriveStatus {
  availability: GoogleDriveAvailability;
  connected: boolean;
  email: string | null;
  autoBackupEnabled: boolean;
  lastBackupAt: string | null;
  remoteBackup: DriveBackupInfo | null;
}

export interface ConectarDriveResult {
  ok: boolean;
  cancelled?: boolean;
  email?: string;
  message?: string;
}

export interface BackupDriveResult {
  ok: boolean;
  backup?: DriveBackupInfo;
  message?: string;
}

export interface RestaurarDriveResult {
  ok: boolean;
  summary?: RestoreBackupSummary;
  message?: string;
}

interface GoogleSignInModule {
  GoogleSignin: typeof GoogleSigninType;
  statusCodes: typeof StatusCodesType;
}

let cachedModule: GoogleSignInModule | null = null;
let configured = false;

function getGoogleSignInModule(): GoogleSignInModule | null {
  if (Platform.OS !== "android" && Platform.OS !== "ios") {
    return null;
  }

  if (cachedModule) {
    return cachedModule;
  }

  // Evita crash em Expo Go/Web onde o TurboModule nativo não está linkado
  const nativeMod = TurboModuleRegistry.get("RNGoogleSignin");
  if (!nativeMod) {
    return null;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require("@react-native-google-signin/google-signin") as GoogleSignInModule;
    cachedModule = mod;
    return mod;
  } catch (error) {
    console.warn("Módulo nativo Google Sign-In indisponível:", error);
    return null;
  }
}

export function checkGoogleDriveAvailability(): GoogleDriveAvailability {
  if (Platform.OS !== "android" && Platform.OS !== "ios") {
    return "unsupported_platform";
  }

  if (!GOOGLE_WEB_CLIENT_ID) {
    return "missing_client_id";
  }

  const mod = getGoogleSignInModule();
  if (!mod) {
    return "native_module_missing";
  }

  return "available";
}

function ensureConfigured(): GoogleSignInModule | null {
  const mod = getGoogleSignInModule();
  if (!mod || !GOOGLE_WEB_CLIENT_ID) return null;

  if (!configured) {
    mod.GoogleSignin.configure({
      webClientId: GOOGLE_WEB_CLIENT_ID,
      scopes: [DRIVE_APPDATA_SCOPE],
      offlineAccess: false,
    });
    configured = true;
  }

  return mod;
}

export async function isGoogleDriveAutoBackupEnabled(): Promise<boolean> {
  const val = await getConfiguracao(GOOGLE_DRIVE_AUTO_BACKUP_KEY, "false");
  return val === "true";
}

export async function setGoogleDriveAutoBackupEnabled(
  enabled: boolean
): Promise<void> {
  await setConfiguracao(
    GOOGLE_DRIVE_AUTO_BACKUP_KEY,
    enabled ? "true" : "false"
  );
}

async function obterUsuarioConectado(): Promise<{
  email: string;
  scopes: string[];
} | null> {
  const mod = ensureConfigured();
  if (!mod) return null;

  try {
    const current = mod.GoogleSignin.getCurrentUser();
    if (current?.user?.email) {
      return {
        email: current.user.email,
        scopes: current.scopes || [],
      };
    }

    if (mod.GoogleSignin.hasPreviousSignIn()) {
      const silent = await mod.GoogleSignin.signInSilently();
      if (silent.type === "success" && silent.data?.user?.email) {
        return {
          email: silent.data.user.email,
          scopes: silent.data.scopes || [],
        };
      }
    }
  } catch (error) {
    console.warn("Não foi possível restaurar sessão silenciosa do Google:", error);
  }

  return null;
}

async function obterAccessToken(forceRefresh = false): Promise<string> {
  const mod = ensureConfigured();
  if (!mod) {
    throw new Error("Google Sign-In não está disponível neste build.");
  }

  const user = await obterUsuarioConectado();
  if (!user) {
    throw new Error("Conecte sua conta Google antes de acessar o Google Drive.");
  }

  if (forceRefresh) {
    try {
      const oldTokens = await mod.GoogleSignin.getTokens();
      if (oldTokens.accessToken) {
        await mod.GoogleSignin.clearCachedAccessToken(oldTokens.accessToken);
      }
    } catch {
      // Ignora erro ao limpar cache antigo
    }
  }

  const tokens = await mod.GoogleSignin.getTokens();
  if (!tokens.accessToken) {
    throw new Error("Não foi possível obter o token de acesso do Google Drive.");
  }

  return tokens.accessToken;
}

async function driveFetch(
  url: string,
  init: RequestInit = {}
): Promise<Response> {
  let token = await obterAccessToken(false);

  const doRequest = (accessToken: string) =>
    fetch(url, {
      ...init,
      headers: {
        ...(init.headers || {}),
        Authorization: `Bearer ${accessToken}`,
      },
    });

  let response = await doRequest(token);

  // Se o token expirou, limpa o cache e tenta uma vez com token renovado
  if (response.status === 401) {
    token = await obterAccessToken(true);
    response = await doRequest(token);
  }

  return response;
}

export async function buscarInfoBackupRemoto(): Promise<DriveBackupInfo | null> {
  const query = encodeURIComponent(
    `name='${BACKUP_FILE_NAME}' and trashed=false`
  );
  const fields = encodeURIComponent("files(id,name,modifiedTime,size)");
  const url = `${DRIVE_API_BASE}/files?spaces=appDataFolder&q=${query}&fields=${fields}&orderBy=modifiedTime%20desc&pageSize=1`;

  const response = await driveFetch(url, { method: "GET" });
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      `Erro ao consultar Google Drive (${response.status}): ${errText || "falha na requisição"}`
    );
  }

  const json = (await response.json()) as {
    files?: { id: string; name: string; modifiedTime: string; size?: string }[];
  };

  const file = json.files?.[0];
  if (!file) return null;

  return {
    id: file.id,
    name: file.name,
    modifiedTime: file.modifiedTime,
    size: Number(file.size || 0),
  };
}

export async function getGoogleDriveStatus(
  fetchRemoteInfo = true
): Promise<GoogleDriveStatus> {
  const availability = checkGoogleDriveAvailability();
  const [autoBackupEnabled, lastBackupAt, savedEmail] = await Promise.all([
    isGoogleDriveAutoBackupEnabled(),
    getConfiguracao(GOOGLE_DRIVE_LAST_BACKUP_KEY, ""),
    getConfiguracao(GOOGLE_DRIVE_EMAIL_KEY, ""),
  ]);

  if (availability !== "available") {
    return {
      availability,
      connected: false,
      email: null,
      autoBackupEnabled: false,
      lastBackupAt: lastBackupAt || null,
      remoteBackup: null,
    };
  }

  const user = await obterUsuarioConectado();
  if (!user) {
    return {
      availability,
      connected: false,
      email: null,
      autoBackupEnabled: false,
      lastBackupAt: lastBackupAt || null,
      remoteBackup: null,
    };
  }

  if (user.email !== savedEmail) {
    await setConfiguracao(GOOGLE_DRIVE_EMAIL_KEY, user.email);
  }

  let remoteBackup: DriveBackupInfo | null = null;
  if (fetchRemoteInfo) {
    try {
      remoteBackup = await buscarInfoBackupRemoto();
      if (remoteBackup?.modifiedTime) {
        await setConfiguracao(
          GOOGLE_DRIVE_LAST_BACKUP_KEY,
          remoteBackup.modifiedTime
        );
      }
    } catch (error) {
      console.warn("Não foi possível consultar backup remoto no Drive:", error);
    }
  }

  return {
    availability,
    connected: true,
    email: user.email,
    autoBackupEnabled,
    lastBackupAt: remoteBackup?.modifiedTime || lastBackupAt || null,
    remoteBackup,
  };
}

export async function conectarGoogleDrive(): Promise<ConectarDriveResult> {
  const availability = checkGoogleDriveAvailability();
  if (availability !== "available") {
    const messages: Record<
      Exclude<GoogleDriveAvailability, "available">,
      string
    > = {
      unsupported_platform:
        "O backup no Google Drive está disponível apenas no aplicativo mobile.",
      missing_client_id:
        "EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID não configurado no arquivo .env.",
      native_module_missing:
        "O módulo nativo do Google Sign-In não está disponível neste build. Gere um APK/Development Build para usar esta integração.",
    };
    return { ok: false, message: messages[availability] };
  }

  const mod = ensureConfigured();
  if (!mod) {
    return {
      ok: false,
      message: "Não foi possível inicializar o Google Sign-In.",
    };
  }

  try {
    await mod.GoogleSignin.hasPlayServices({
      showPlayServicesUpdateDialog: true,
    });

    const response = await mod.GoogleSignin.signIn();
    if (response.type === "cancelled") {
      return { ok: false, cancelled: true };
    }

    let userData = response.data;
    const scopes = userData.scopes || [];
    if (!scopes.includes(DRIVE_APPDATA_SCOPE)) {
      const scopeRes = await mod.GoogleSignin.addScopes({
        scopes: [DRIVE_APPDATA_SCOPE],
      });
      if (!scopeRes || scopeRes.type === "cancelled") {
        return {
          ok: false,
          message:
            "Permissão de acesso à pasta privada do app no Google Drive não foi concedida.",
        };
      }
      userData = scopeRes.data;
    }

    // Valida que conseguimos gerar o accessToken do Drive
    await mod.GoogleSignin.getTokens();
    await setConfiguracao(GOOGLE_DRIVE_EMAIL_KEY, userData.user.email);

    return {
      ok: true,
      email: userData.user.email,
    };
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";

    if (code === mod.statusCodes.SIGN_IN_CANCELLED) {
      return { ok: false, cancelled: true };
    }
    if (code === mod.statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      return {
        ok: false,
        message: "Google Play Services não disponível ou desatualizado neste aparelho.",
      };
    }

    console.warn("Erro ao conectar Google Drive:", error);
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      message: `Não foi possível conectar ao Google Drive. (${detail})`,
    };
  }
}

export async function desconectarGoogleDrive(): Promise<void> {
  const mod = ensureConfigured();
  if (mod) {
    try {
      await mod.GoogleSignin.signOut();
    } catch (error) {
      console.warn("Erro ao sair da conta Google:", error);
    }
  }
  await setConfiguracao(GOOGLE_DRIVE_AUTO_BACKUP_KEY, "false");
  await setConfiguracao(GOOGLE_DRIVE_EMAIL_KEY, "");
}

function montarMultipartBody(
  metadata: Record<string, unknown>,
  jsonContent: string,
  boundary: string
): string {
  return [
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    JSON.stringify(metadata),
    `--${boundary}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    jsonContent,
    `--${boundary}--`,
  ].join("\r\n");
}

export async function fazerBackupGoogleDrive(): Promise<BackupDriveResult> {
  try {
    const snapshot = await gerarBackupSnapshot();
    const jsonContent = JSON.stringify(snapshot);
    const existing = await buscarInfoBackupRemoto();

    const boundary = `mwe_treino_boundary_${Date.now()}`;
    const fields = encodeURIComponent("id,name,modifiedTime,size");

    let url: string;
    let method: "POST" | "PATCH";
    let metadata: Record<string, unknown>;

    if (existing) {
      // No PATCH do Drive API v3, não enviamos 'parents'
      url = `${DRIVE_UPLOAD_BASE}/files/${existing.id}?uploadType=multipart&fields=${fields}`;
      method = "PATCH";
      metadata = {
        name: BACKUP_FILE_NAME,
        mimeType: "application/json",
      };
    } else {
      url = `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=${fields}`;
      method = "POST";
      metadata = {
        name: BACKUP_FILE_NAME,
        parents: ["appDataFolder"],
        mimeType: "application/json",
      };
    }

    const body = montarMultipartBody(metadata, jsonContent, boundary);

    const response = await driveFetch(url, {
      method,
      headers: {
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `Falha ao enviar backup (${response.status}): ${errText || "erro desconhecido"}`
      );
    }

    const saved = (await response.json()) as {
      id: string;
      name: string;
      modifiedTime: string;
      size?: string;
    };

    const backup: DriveBackupInfo = {
      id: saved.id,
      name: saved.name,
      modifiedTime: saved.modifiedTime || snapshot.exportedAt,
      size: Number(saved.size || jsonContent.length),
    };

    await setConfiguracao(GOOGLE_DRIVE_LAST_BACKUP_KEY, backup.modifiedTime);

    return { ok: true, backup };
  } catch (error) {
    console.warn("Erro ao fazer backup no Google Drive:", error);
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Não foi possível salvar o backup no Google Drive.",
    };
  }
}

export async function restaurarBackupGoogleDrive(): Promise<RestaurarDriveResult> {
  try {
    const existing = await buscarInfoBackupRemoto();
    if (!existing) {
      return {
        ok: false,
        message: "Nenhum backup foi encontrado nesta conta do Google Drive.",
      };
    }

    const url = `${DRIVE_API_BASE}/files/${existing.id}?alt=media`;
    const response = await driveFetch(url, { method: "GET" });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `Falha ao baixar backup (${response.status}): ${errText || "erro desconhecido"}`
      );
    }

    const rawJson: unknown = await response.json();
    const summary = await restaurarBackupSnapshot(rawJson);

    return { ok: true, summary };
  } catch (error) {
    console.warn("Erro ao restaurar backup do Google Drive:", error);
    return {
      ok: false,
      message:
        error instanceof Error
          ? error.message
          : "Não foi possível restaurar o backup do Google Drive.",
    };
  }
}

/**
 * Executa backup automático silencioso no Google Drive ao finalizar treino,
 * somente se o usuário conectou a conta e ativou o backup automático. Nunca lança erro.
 */
export async function fazerBackupDriveSeAutoAtivo(): Promise<void> {
  try {
    if (checkGoogleDriveAvailability() !== "available") return;
    const autoAtivo = await isGoogleDriveAutoBackupEnabled();
    if (!autoAtivo) return;

    const user = await obterUsuarioConectado();
    if (!user) return;

    await fazerBackupGoogleDrive();
  } catch (error) {
    console.warn("Falha silenciosa no backup automático do Google Drive:", error);
  }
}
