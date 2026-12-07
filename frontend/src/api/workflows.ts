import api from "./api"

export type WorkflowStep = { skill_id: number; name: string }
export type Workflow = {
  id: number
  owner_id: number
  title: string
  description: string
  steps: WorkflowStep[]
  created_at: string
  updated_at: string
}
export type WorkflowInput = Pick<Workflow, "title" | "description" | "steps">

export const getWorkflows = () => api.get<Workflow[]>("/workflows").then((r) => r.data)
export const createWorkflow = (data: WorkflowInput) => api.post<Workflow>("/workflows", data).then((r) => r.data)
export const updateWorkflow = (id: number, data: WorkflowInput) => api.put<Workflow>(`/workflows/${id}`, data).then((r) => r.data)
