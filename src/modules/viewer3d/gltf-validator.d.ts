// Khronos glTF doğrulayıcısının (Dart'tan derlenmiş) kullanılan kısmı; paket tip bildirimi taşımıyor.
declare module "gltf-validator" {
  export function validateBytes(
    data: Uint8Array,
    options?: { uri?: string; format?: "glb" | "gltf"; maxIssues?: number; ignoredIssues?: string[] },
  ): Promise<unknown>;
  export function version(): string;
}
