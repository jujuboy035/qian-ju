/** 与 Worker 的手账 API 通信，沿用 JSON 和表单上传两种请求格式。 */
export async function journalRequest<T = unknown>(
  path: string,
  body?: object,
  method = 'POST',
): Promise<T> {
  const form = body instanceof FormData;
  const response = await fetch(
    '/api/' + path,
    body
      ? {
          method,
          headers: form ? {} : { 'Content-Type': 'application/json' },
          body: form ? body : JSON.stringify(body),
        }
      : {},
  );
  const result = await response.json();
  if (!response.ok) {
    const message = (result as { error?: string } | null)?.error;
    throw new Error(message || '保存失败，请稍后重试。');
  }
  return result as T;
}
