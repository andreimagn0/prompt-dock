import api from "./api"

export type Workspace = {
  id: number
  owner_id: number
  title: string
  description: string
  skill_ids: number[]
  created_at: string
  updated_at: string
}
export type WorkspaceInput = Pick<Workspace, "title" | "description" | "skill_ids">

export const getWorkspaces = () => api.get<Workspace[]>("/workspaces").then((r) => r.data)
export const createWorkspace = (data: WorkspaceInput) => api.post<Workspace>("/workspaces", data).then((r) => r.data)
export const updateWorkspace = (id: number, data: WorkspaceInput) => api.put<Workspace>(`/workspaces/${id}`, data).then((r) => r.data)
