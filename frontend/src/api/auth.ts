import api from "./api"

export type User = {
    id: number; 
    username: string;
    email: string;
    created_at: string;
    avatar_updated_at?: string | null; // null without a profile picture
}

export type Token = {
    message: string;
}

export const register = (data: {username: string; email: string; password: string}) => 
    api.post<User>("/auth/register", data).then((r) => r.data)

export const login = (data: {identifier: string; password: string}) =>
    api.post<Token>("/auth/login", data).then((r) => r.data)

export const logout = () => api.post("/auth/logout")

export const getMe = () => api.get<User>("/users/me").then((r) => r.data)