import api from "./api"
import type { Skill } from "./skills"

export type Collection = {
  id: number
  name: string
  created_at: string
  skill_ids: number[]
}

export type CollectionDetail = {
  id: number
  name: string
  created_at: string
  skills: Skill[]
}

export const getCollections = () =>
  api.get<Collection[]>("/collections").then((r) => r.data)

export const createCollection = (name: string) =>
  api.post<Collection>("/collections", { name }).then((r) => r.data)

export const renameCollection = (id: number, name: string) =>
  api.patch<Collection>(`/collections/${id}`, { name }).then((r) => r.data)

export const deleteCollection = (id: number) =>
  api.delete(`/collections/${id}`)

export const getCollection = (id: number) =>
  api.get<CollectionDetail>(`/collections/${id}`).then((r) => r.data)

export const addToCollection = (id: number, skillId: number) =>
  api
    .post<Collection>(`/collections/${id}/skills/${skillId}`)
    .then((r) => r.data)

export const removeFromCollection = (id: number, skillId: number) =>
  api.delete(`/collections/${id}/skills/${skillId}`)
