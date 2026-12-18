import { APP_VERSION } from "@/src/constants/appInfo";
import { db, initDatabase } from "@/src/database/database";

export const BACKUP_SCHEMA_VERSION = 1;

interface ExercicioRow {
  id: number;
  nome: string;
  descricao: string | null;
  grupo_muscular: string;
}

interface TreinoRow {
  id: number;
  nome: string;
}

interface ExercicioTreinoRow {
  id: number;
  treino_id: number;
  exercicio_id: number;
  repeticoes: number;
  series: number;
  descanso: number;
  carga: number;
  ordem: number;
}

interface HistoricoSessaoRow {
  id: number;
  treino_id: number | null;
  nome_treino: string;
  data_inicio: string;
  data_fim: string;
  duracao_segundos: number;
  exercicios_concluidos: number;
  total_exercicios: number;
  health_connect_id: string | null;
}

interface HistoricoSessaoExercicioRow {
  id: number;
  sessao_id: number;
  exercicio_id: number | null;
  nome_exercicio: string;
  series_feitas: number;
  repeticoes: number;
  carga: number;
}

interface ConfiguracaoRow {
  chave: string;
  valor: string;
}

export interface BackupSnapshot {
  schemaVersion: number;
  appVersion: string;
  exportedAt: string;
  data: {
    exercicios: ExercicioRow[];
    treinos: TreinoRow[];
    exercicio_treino: ExercicioTreinoRow[];
    historico_sessoes: HistoricoSessaoRow[];
    historico_sessao_exercicios: HistoricoSessaoExercicioRow[];
    configuracoes: ConfiguracaoRow[];
  };
}

export interface RestoreBackupSummary {
  exercicios: number;
  treinos: number;
  sessoesHistorico: number;
  exportedAt: string;
}

function isDeviceLocalConfigKey(chave: string): boolean {
  return (
    chave.startsWith("integracao_google_drive_") ||
    chave.startsWith("integracao_health_connect_")
  );
}

/**
 * Gera um snapshot JSON completo e consistente de todas as tabelas de dados do usuário.
 */
export async function gerarBackupSnapshot(): Promise<BackupSnapshot> {
  await initDatabase();

  const [
    exercicios,
    treinos,
    exercicioTreino,
    historicoSessoes,
    historicoSessaoExercicios,
    configuracoes,
  ] = await Promise.all([
    db.getAllAsync<ExercicioRow>(
      `SELECT id, nome, descricao, grupo_muscular FROM exercicios ORDER BY id ASC;`
    ),
    db.getAllAsync<TreinoRow>(`SELECT id, nome FROM treinos ORDER BY id ASC;`),
    db.getAllAsync<ExercicioTreinoRow>(
      `SELECT id, treino_id, exercicio_id, repeticoes, series, descanso, carga, ordem FROM exercicio_treino ORDER BY id ASC;`
    ),
    db.getAllAsync<HistoricoSessaoRow>(
      `SELECT id, treino_id, nome_treino, data_inicio, data_fim, duracao_segundos, exercicios_concluidos, total_exercicios, health_connect_id FROM historico_sessoes ORDER BY id ASC;`
    ),
    db.getAllAsync<HistoricoSessaoExercicioRow>(
      `SELECT id, sessao_id, exercicio_id, nome_exercicio, series_feitas, repeticoes, carga FROM historico_sessao_exercicios ORDER BY id ASC;`
    ),
    db.getAllAsync<ConfiguracaoRow>(
      `SELECT chave, valor FROM configuracoes ORDER BY chave ASC;`
    ),
  ]);

  // Não salva chaves de estado de integração locais do aparelho
  const configuracoesExportaveis = configuracoes.filter(
    (c) => !isDeviceLocalConfigKey(c.chave)
  );

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    appVersion: APP_VERSION,
    exportedAt: new Date().toISOString(),
    data: {
      exercicios,
      treinos,
      exercicio_treino: exercicioTreino,
      historico_sessoes: historicoSessoes,
      historico_sessao_exercicios: historicoSessaoExercicios,
      configuracoes: configuracoesExportaveis,
    },
  };
}

/**
 * Valida a estrutura do JSON de backup antes de qualquer modificação no SQLite.
 */
export function validarBackupSnapshot(raw: unknown): BackupSnapshot {
  if (!raw || typeof raw !== "object") {
    throw new Error("Arquivo de backup inválido ou corrompido.");
  }

  const obj = raw as Partial<BackupSnapshot>;

  if (typeof obj.schemaVersion !== "number" || obj.schemaVersion > BACKUP_SCHEMA_VERSION) {
    throw new Error(
      "Versão de backup incompatível. Atualize o MWE Treino para restaurar este backup."
    );
  }

  const data = obj.data;
  if (
    !data ||
    typeof data !== "object" ||
    !Array.isArray(data.exercicios) ||
    !Array.isArray(data.treinos) ||
    !Array.isArray(data.exercicio_treino) ||
    !Array.isArray(data.historico_sessoes) ||
    !Array.isArray(data.historico_sessao_exercicios) ||
    !Array.isArray(data.configuracoes)
  ) {
    throw new Error(
      "Estrutura do arquivo de backup incompleta ou corrompida."
    );
  }

  return {
    schemaVersion: obj.schemaVersion,
    appVersion: typeof obj.appVersion === "string" ? obj.appVersion : "desconhecida",
    exportedAt: typeof obj.exportedAt === "string" ? obj.exportedAt : new Date().toISOString(),
    data,
  };
}

/**
 * Restaura um snapshot de backup de forma atômica (tudo ou nada via transação SQLite),
 * preservando as configurações de integração locais do aparelho atual.
 */
export async function restaurarBackupSnapshot(
  rawSnapshot: unknown
): Promise<RestoreBackupSummary> {
  const snapshot = validarBackupSnapshot(rawSnapshot);
  await initDatabase();

  // Preserva chaves de integração específicas deste dispositivo
  const configsAtuais = await db.getAllAsync<ConfiguracaoRow>(
    `SELECT chave, valor FROM configuracoes;`
  );
  const configsLocaisPreservadas = configsAtuais.filter((c) =>
    isDeviceLocalConfigKey(c.chave)
  );

  await db.withTransactionAsync(async () => {
    // Limpa tabelas respeitando dependências (filhos antes dos pais)
    await db.execAsync(`
      DELETE FROM sessao_ativa_treino;
      DELETE FROM historico_sessao_exercicios;
      DELETE FROM historico_sessoes;
      DELETE FROM exercicio_treino;
      DELETE FROM treinos;
      DELETE FROM exercicios;
      DELETE FROM configuracoes;
    `);

    for (const ex of snapshot.data.exercicios) {
      await db.runAsync(
        `INSERT INTO exercicios (id, nome, descricao, grupo_muscular) VALUES (?, ?, ?, ?);`,
        [ex.id, ex.nome, ex.descricao ?? null, ex.grupo_muscular || "Geral"]
      );
    }

    for (const treino of snapshot.data.treinos) {
      await db.runAsync(`INSERT INTO treinos (id, nome) VALUES (?, ?);`, [
        treino.id,
        treino.nome,
      ]);
    }

    for (const item of snapshot.data.exercicio_treino) {
      await db.runAsync(
        `INSERT INTO exercicio_treino (id, treino_id, exercicio_id, repeticoes, series, descanso, carga, ordem)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          item.id,
          item.treino_id,
          item.exercicio_id,
          item.repeticoes,
          item.series,
          item.descanso,
          item.carga,
          item.ordem ?? 0,
        ]
      );
    }

    for (const sessao of snapshot.data.historico_sessoes) {
      await db.runAsync(
        `INSERT INTO historico_sessoes (id, treino_id, nome_treino, data_inicio, data_fim, duracao_segundos, exercicios_concluidos, total_exercicios, health_connect_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          sessao.id,
          sessao.treino_id ?? null,
          sessao.nome_treino,
          sessao.data_inicio,
          sessao.data_fim,
          sessao.duracao_segundos,
          sessao.exercicios_concluidos,
          sessao.total_exercicios,
          sessao.health_connect_id ?? null,
        ]
      );
    }

    for (const exSessao of snapshot.data.historico_sessao_exercicios) {
      await db.runAsync(
        `INSERT INTO historico_sessao_exercicios (id, sessao_id, exercicio_id, nome_exercicio, series_feitas, repeticoes, carga)
         VALUES (?, ?, ?, ?, ?, ?, ?);`,
        [
          exSessao.id,
          exSessao.sessao_id,
          exSessao.exercicio_id ?? null,
          exSessao.nome_exercicio,
          exSessao.series_feitas,
          exSessao.repeticoes,
          exSessao.carga,
        ]
      );
    }

    for (const cfg of snapshot.data.configuracoes) {
      if (!isDeviceLocalConfigKey(cfg.chave)) {
        await db.runAsync(
          `INSERT INTO configuracoes (chave, valor) VALUES (?, ?)
           ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor;`,
          [cfg.chave, cfg.valor]
        );
      }
    }

    for (const cfgLocal of configsLocaisPreservadas) {
      await db.runAsync(
        `INSERT INTO configuracoes (chave, valor) VALUES (?, ?)
         ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor;`,
        [cfgLocal.chave, cfgLocal.valor]
      );
    }
  });

  return {
    exercicios: snapshot.data.exercicios.length,
    treinos: snapshot.data.treinos.length,
    sessoesHistorico: snapshot.data.historico_sessoes.length,
    exportedAt: snapshot.exportedAt,
  };
}
