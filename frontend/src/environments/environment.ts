export const environment = {
  production: false,
  apiUrl: 'http://localhost:8081/api',
  cognito: {
    region: 'us-east-1',
    userPoolId: 'us-east-2_trFQhGx0Q',
    userPoolClientId: '16mlsltfoku7btvf1dbonchqtd',
  },
  storage: {
    basePath: '/storage',
    maxFileSizeMb: 100,
    usePresignedUpload: false,
    acceptedTypes: {
      image: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'],
      video: ['video/mp4', 'video/webm', 'video/quicktime'],
      file: [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/plain',
        'text/csv',
        'application/zip',
      ],
    },
  },
};
