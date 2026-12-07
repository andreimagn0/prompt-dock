type Props = {
  message?: string
  // Optional next step, such as a link to create or discover skills
  action?: React.ReactNode
}

export function EmptyState({ message = "Nothing here yet.", action }: Props) {
  if (!action) {
    return <p className="py-12 text-center text-muted-foreground">{message}</p>
  }

  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-muted-foreground">{message}</p>
      {action}
    </div>
  )
}
