import {
  getConfiguracao,
  setConfiguracao,
} from "@/src/database/configuracaoRepository";
import {
  getSessoesPendentesHealthConnect,
  marcarSessaoSincronizadaHealthConnect,
} from "@/src/database/historicoRepository";
import { HistoricoSessao } from "@/src/types";
import { Linking, Platform } from "react-native";
import {
  ExerciseSessionRecord,
  ExerciseType,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  insertRecords,
  openHealthConnectSettings,
  Permission,
  RecordingMethod,
  requestPermission,
  SdkAvailabilityStatus,
} from "react-native-health-connect";

export const HEALTH_CONNECT_ENABLED_KEY = "integracao_health_connect_ativa";
export const HEALTH_CONNECT_LAST_SYNC_KEY =
  "integracao_health_connect_ultima_sync";

const HEALTH_CONNECT_PLAY_STORE_PACKAGE = "com.google.android.apps.healthdata";

const REQUIRED_PERMISSIONS: Permission[] = [
  { accessType: "write", recordType: "ExerciseSession" },
];

export type HealthConnectAvailability =
  | "available"
  | "provider_update_required"
  | "unavailable"
  | "unsupported_platform"
  | "native_module_missing";

export interface HealthConnectStatus {
  availability: HealthConnectAvailability;
  enabled: boolean;
  hasPermission: boolean;
  lastSyncAt: string | null;
}

export interface AtivarHealthConnectResult {
  ok: boolean;
  reason?:
    | HealthConnectAvailability
    | "permission_denied"
    | "init_failed"
    | "unknown_error";
  message?: string;
}

export interface SincronizacaoSessaoResult {
  synced: boolean;
  recordId?: string;
  error?: string;
}

export interface SincronizacaoHistoricoResult {
  total: number;
  sincronizados: number;
  falhas: number;
}

let sdkInitialized = false;

function isNativeLinkError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message : String(error ?? "");
  return (
    message.includes("doesn't seem to be linked") ||
    message.includes("Expo Go") ||
    message.includes("NativeHealthConnect")
  );
}

export async function isHealthConnectEnabled(): Promise<boolean> {
  const val = await getConfiguracao(HEALTH_CONNECT_ENABLED_KEY, "false");
  return val === "true";
}

export async function getHealthConnectLastSync(): Promise<string | null> {
  const val = await getConfiguracao(HEALTH_CONNECT_LAST_SYNC_KEY, "");
  return val ? val : null;
}

export async function checkHealthConnectAvailability(): Promise<HealthConnectAvailability> {
  if (Platform.OS !== "android") {
    return "unsupported_platform";
  }

  try {
    const status = await getSdkStatus();
    if (status === SdkAvailabilityStatus.SDK_AVAILABLE) {
      return "available";
    }
    if (
      status === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED
    ) {
      return "provider_update_required";
    }
    return "unavailable";
  } catch (error) {
    if (isNativeLinkError(error)) {
      return "native_module_missing";
    }
    console.warn("Erro ao verificar disponibilidade do Health Connect:", error);
    return "unavailable";
  }
}

async function ensureInitialized(): Promise<boolean> {
  if (Platform.OS !== "android") return false;
  if (sdkInitialized) return true;

  try {
    const initialized = await initialize();
    sdkInitialized = initialized;
    return initialized;
  } catch (error) {
    console.warn("Erro ao inicializar Health Connect:", error);
    return false;
  }
}

export async function hasHealthConnectPermission(): Promise<boolean> {
  if (Platform.OS !== "android") return false;

  try {
    const initialized = await ensureInitialized();
    if (!initialized) return false;

    const granted = await getGrantedPermissions();
    return granted.some(
      (p) =>
        "recordType" in p &&
        p.recordType === "ExerciseSession" &&
        p.accessType === "write"
    );
  } catch (error) {
    console.warn("Erro ao verificar permissões do Health Connect:", error);
    return false;
  }
}

export async function getHealthConnectStatus(): Promise<HealthConnectStatus> {
  const [enabled, lastSyncAt, availability] = await Promise.all([
    isHealthConnectEnabled(),
    getHealthConnectLastSync(),
    checkHealthConnectAvailability(),
  ]);

  let hasPermission = false;
  if (availability === "available") {
    hasPermission = await hasHealthConnectPermission();
  }

  return {
    availability,
    enabled,
    hasPermission,
    lastSyncAt,
  };
}

export async function ativarHealthConnect(): Promise<AtivarHealthConnectResult> {
  const availability = await checkHealthConnectAvailability();

  if (availability !== "available") {
    const messages: Record<Exclude<HealthConnectAvailability, "available">, string> = {
      unsupported_platform:
        "A integração com Health Connect está disponível apenas no Android.",
      native_module_missing:
        "O módulo nativo do Health Connect não está disponível neste build. Gere um APK/Development Build para utilizar esta integração.",
      provider_update_required:
        "O app Health Connect precisa ser instalado ou atualizado pela Google Play Store antes de ativar a integração.",
      unavailable:
        "O Health Connect não está disponível neste dispositivo Android.",
    };

    return {
      ok: false,
      reason: availability,
      message: messages[availability],
    };
  }

  try {
    const initialized = await ensureInitialized();
    if (!initialized) {
      return {
        ok: false,
        reason: "init_failed",
        message: "Não foi possível inicializar o Health Connect.",
      };
    }

    const granted = await requestPermission(REQUIRED_PERMISSIONS);
    const hasWriteExercise = granted.some(
      (p) =>
        "recordType" in p &&
        p.recordType === "ExerciseSession" &&
        p.accessType === "write"
    );

    if (!hasWriteExercise) {
      await setConfiguracao(HEALTH_CONNECT_ENABLED_KEY, "false");
      return {
        ok: false,
        reason: "permission_denied",
        message:
          "Permissão de gravação de exercícios não concedida no Health Connect.",
      };
    }

    await setConfiguracao(HEALTH_CONNECT_ENABLED_KEY, "true");
    return { ok: true };
  } catch (error) {
    console.warn("Erro ao ativar Health Connect:", error);
    return {
      ok: false,
      reason: "unknown_error",
      message:
        "Ocorreu um erro ao solicitar permissão no Health Connect. Tente novamente.",
    };
  }
}

export async function desativarHealthConnect(): Promise<void> {
  // Conforme recomendação oficial do Health Connect, desligamos a sincronização
  // no estado interno do app; a revogação a nível de SO pode ser feita nas
  // configurações do Health Connect pelo usuário.
  await setConfiguracao(HEALTH_CONNECT_ENABLED_KEY, "false");
}

export async function abrirConfiguracoesHealthConnect(): Promise<boolean> {
  if (Platform.OS !== "android") return false;
  try {
    openHealthConnectSettings();
    return true;
  } catch (error) {
    console.warn("Erro ao abrir configurações do Health Connect:", error);
    return false;
  }
}

export async function abrirPlayStoreHealthConnect(): Promise<void> {
  const marketUrl = `market://details?id=${HEALTH_CONNECT_PLAY_STORE_PACKAGE}`;
  const webUrl = `https://play.google.com/store/apps/details?id=${HEALTH_CONNECT_PLAY_STORE_PACKAGE}`;

  try {
    const canOpenMarket = await Linking.canOpenURL(marketUrl);
    await Linking.openURL(canOpenMarket ? marketUrl : webUrl);
  } catch {
    await Linking.openURL(webUrl);
  }
}

function montarNotasSessao(sessao: HistoricoSessao): string {
  const cabecalho = `MWE Treino • ${sessao.exercicios_concluidos}/${sessao.total_exercicios} exercícios concluídos`;
  if (!sessao.exercicios || sessao.exercicios.length === 0) {
    return cabecalho;
  }

  const linhas = sessao.exercicios.slice(0, 20).map((ex) => {
    const cargaTxt = ex.carga > 0 ? ` (${ex.carga} kg)` : "";
    return `• ${ex.nome_exercicio}: ${ex.series_feitas}x${ex.repeticoes}${cargaTxt}`;
  });

  if (sessao.exercicios.length > 20) {
    linhas.push(`• ...e mais ${sessao.exercicios.length - 20} exercícios`);
  }

  return `${cabecalho}\n${linhas.join("\n")}`;
}

function construirRegistroExercicio(
  sessao: HistoricoSessao
): ExerciseSessionRecord {
  const startDate = new Date(sessao.data_inicio);
  let endDate = new Date(sessao.data_fim);

  const startMs = Number.isNaN(startDate.getTime())
    ? Date.now() - Math.max(60, sessao.duracao_segundos) * 1000
    : startDate.getTime();

  let endMs = Number.isNaN(endDate.getTime()) ? Date.now() : endDate.getTime();

  // O Health Connect exige estritamente endTime > startTime
  if (endMs <= startMs) {
    endMs = startMs + Math.max(1, sessao.duracao_segundos) * 1000;
  }
  endDate = new Date(endMs);

  return {
    recordType: "ExerciseSession",
    startTime: new Date(startMs).toISOString(),
    endTime: endDate.toISOString(),
    exerciseType: ExerciseType.STRENGTH_TRAINING,
    title: sessao.nome_treino || "Treino de Musculação",
    notes: montarNotasSessao(sessao),
    metadata: {
      clientRecordId: `mwe-treino-sessao-${sessao.id}`,
      clientRecordVersion: 1,
      recordingMethod: RecordingMethod.RECORDING_METHOD_ACTIVELY_RECORDED,
    },
  };
}

export async function sincronizarSessaoHealthConnect(
  sessao: HistoricoSessao
): Promise<SincronizacaoSessaoResult> {
  if (Platform.OS !== "android") {
    return { synced: false, error: "Plataforma não suportada" };
  }

  try {
    const availability = await checkHealthConnectAvailability();
    if (availability !== "available") {
      return { synced: false, error: "Health Connect indisponível" };
    }

    const initialized = await ensureInitialized();
    if (!initialized) {
      return { synced: false, error: "Falha ao inicializar Health Connect" };
    }

    const hasPerm = await hasHealthConnectPermission();
    if (!hasPerm) {
      return { synced: false, error: "Permissão não concedida" };
    }

    const record = construirRegistroExercicio(sessao);
    const ids = await insertRecords([record]);
    const recordId = ids[0] || `mwe-treino-sessao-${sessao.id}`;

    await marcarSessaoSincronizadaHealthConnect(sessao.id, recordId);
    await setConfiguracao(
      HEALTH_CONNECT_LAST_SYNC_KEY,
      new Date().toISOString()
    );

    return { synced: true, recordId };
  } catch (error) {
    console.warn(
      `Erro ao sincronizar sessão #${sessao.id} com Health Connect:`,
      error
    );
    return {
      synced: false,
      error: error instanceof Error ? error.message : "Erro desconhecido",
    };
  }
}

/**
 * Envia automaticamente uma sessão recém-finalizada para o Health Connect
 * caso a integração esteja ativada nas configurações. Nunca lança erro.
 */
export async function sincronizarSessaoSeAtivo(
  sessao: HistoricoSessao
): Promise<SincronizacaoSessaoResult> {
  try {
    const ativo = await isHealthConnectEnabled();
    if (!ativo) {
      return { synced: false };
    }
    return await sincronizarSessaoHealthConnect(sessao);
  } catch (error) {
    console.warn("Falha silenciosa ao sincronizar treino com Health Connect:", error);
    return { synced: false };
  }
}

/**
 * Sincroniza todas as sessões do histórico local que ainda não foram enviadas ao Health Connect.
 */
export async function sincronizarHistoricoPendente(): Promise<SincronizacaoHistoricoResult> {
  const pendentes = await getSessoesPendentesHealthConnect();
  let sincronizados = 0;
  let falhas = 0;

  for (const sessao of pendentes) {
    const res = await sincronizarSessaoHealthConnect(sessao);
    if (res.synced) {
      sincronizados += 1;
    } else {
      falhas += 1;
    }
  }

  return {
    total: pendentes.length,
    sincronizados,
    falhas,
  };
}
