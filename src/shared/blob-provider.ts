export interface BlobResult {
  conteudo: string;
  binario: boolean;
}

export interface BlobProvider {
  getBlob(stepId: string, caminho: string): Promise<BlobResult | null>;
}
