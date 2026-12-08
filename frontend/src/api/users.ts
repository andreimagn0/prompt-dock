import api from "./api"
import type { User } from "./auth"
import type { SkillList } from "./skills";

export type PublicUser = { id: number; username: string; created_at: string; avatar_updated_at?: string | null }

export type UpdateUserData = {
    current_password: string
    username?: string
    email?: string
    new_password?: string
}

export const updateMe = (data: UpdateUserData) => 
    api.put<User>("/users/me", data).then((res) => res.data)

export const deleteMe = () => api.delete("/users/me")

export const getUser = (id: string) =>
    api.get<PublicUser>(`/users/${id}`).then((r) => r.data)

export const getUserSkills = (
    id: number | string, 
    params?: { limit?: number }
) =>  api.get<SkillList>(`/users/${id}/skills`, {params }).then((r) => r.data)

// GET /users/me/skills: the logged-in user's own skills, private ones included, newest first
export const getMySkills = (params?: { page?: number; limit?: number }) =>
    api.get<SkillList>("/users/me/skills", { params }).then((r) => r.data)

// PUT /users/me/avatar: a PNG, JPEG or WebP under 2 MB
export const uploadAvatar = (file: File) => {
    const form = new FormData()
    form.append("file", file)
    return api.put<User>("/users/me/avatar", form).then((r) => r.data)
}

export const removeAvatar = () =>
    api.delete<User>("/users/me/avatar").then((r) => r.data)
