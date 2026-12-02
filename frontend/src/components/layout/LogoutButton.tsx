"use client"

import { useAuth } from "@/context/AuthContext"
import { Button } from "@/components/ui/button"
import {
    AlertDialog, 
    AlertDialogAction, 
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog"

export function LogoutButton(props: React.ComponentProps<typeof Button>) {
    const { logout } = useAuth()

    return (
        <AlertDialog>
            <AlertDialogTrigger render={<Button {...props} />} />

            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Log out?</AlertDialogTitle>
                    <AlertDialogDescription>
                        You will need to log in again to create, save, or rate skills.
                    </AlertDialogDescription>
                </AlertDialogHeader>

                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={logout}>Log out</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}