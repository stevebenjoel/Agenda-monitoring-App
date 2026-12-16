import { Client } from 'appwrite'

const endpoint = import.meta.env.VITE_APPWRITE_ENDPOINT?.trim()
const projectId = import.meta.env.VITE_APPWRITE_PROJECT_ID?.trim()

export const appwrite = endpoint && projectId
  ? new Client().setEndpoint(endpoint).setProject(projectId)
  : null
