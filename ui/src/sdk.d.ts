// The host serves the real modules at runtime. These loose declarations only give the build something to type-check against.
declare module '@kirocrew/app-sdk' {
  export const useAppApi: any
  export const useAppInfo: any
}

declare module '@kirocrew/app-sdk/ui' {
  export const PageHeader: any
  export const Card: any
  export const CardTitle: any
  export const Badge: any
  export const StatCard: any
  export const EmptyState: any
  export const Btn: any
  export const Skeleton: any
  export const ErrorNotice: any
  export const Modal: any
}
