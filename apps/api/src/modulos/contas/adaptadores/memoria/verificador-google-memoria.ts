import {
  type Relogio,
  relogioDoSistema,
} from '../../../../compartilhado/dominio/relogio.js';
import {
  ErroDeTokenGoogle,
  type IdentidadeGoogle,
  type VerificadorDeTokenGoogle,
} from '../../dominio/portas.js';

/** Pedido recebido pelo verificador falso, para os testes conferirem. */
export interface VerificacaoPedida {
  readonly idToken: string;
  readonly idadeMaximaS: number | undefined;
}

/**
 * Verificador do ID token do Google para testes e BDD (CA105): nenhum acesso
 * à rede. Só aceita os tokens registrados com `registrar`; qualquer outro é
 * `invalido`. Com `idadeMaximaS`, recusa o token cujo `emitidoEm` está mais
 * longe que isso do `relogio` (o `maxTokenAge` do `jose`). `falharCom` faz a
 * próxima verificação (e as seguintes) lançar o motivo pedido, até `normalizar`.
 */
export class VerificadorGoogleEmMemoria implements VerificadorDeTokenGoogle {
  readonly #tokens = new Map<string, IdentidadeGoogle>();
  readonly #relogio: Relogio;
  #falha: 'invalido' | 'indisponivel' | undefined;
  /** Pedidos recebidos, na ordem. */
  readonly pedidos: VerificacaoPedida[] = [];

  constructor(relogio: Relogio = relogioDoSistema) {
    this.#relogio = relogio;
  }

  /** Aceita `idToken` como o token desta identidade. */
  registrar(idToken: string, identidade: IdentidadeGoogle): void {
    this.#tokens.set(idToken, {
      ...identidade,
      emitidoEm: new Date(identidade.emitidoEm.getTime()),
    });
  }

  falharCom(motivo: 'invalido' | 'indisponivel'): void {
    this.#falha = motivo;
  }

  normalizar(): void {
    this.#falha = undefined;
  }

  async verificar(
    idToken: string,
    opcoes?: { readonly idadeMaximaS?: number },
  ): Promise<IdentidadeGoogle> {
    this.pedidos.push({ idToken, idadeMaximaS: opcoes?.idadeMaximaS });
    if (this.#falha !== undefined) {
      throw new ErroDeTokenGoogle(this.#falha);
    }
    const identidade = this.#tokens.get(idToken);
    if (identidade === undefined) {
      throw new ErroDeTokenGoogle('invalido');
    }
    if (
      opcoes?.idadeMaximaS !== undefined &&
      this.#relogio.agora().getTime() - identidade.emitidoEm.getTime() >
        opcoes.idadeMaximaS * 1000
    ) {
      throw new ErroDeTokenGoogle('invalido');
    }
    return {
      ...identidade,
      emitidoEm: new Date(identidade.emitidoEm.getTime()),
    };
  }
}
