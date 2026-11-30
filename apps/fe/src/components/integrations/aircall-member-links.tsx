import { getApiErrorMessage } from "@/lib/helper/helper";
import {
  getAircallUsers,
  linkAircallUser,
  type AircallUsers,
} from "@/services/aircall/aircall-service";
import { Badge } from "@dashboard/ui/components/badge";
import { Card } from "@dashboard/ui/components/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dashboard/ui/components/select";
import { Spinner } from "@dashboard/ui/components/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@dashboard/ui/components/table";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

const NOT_LINKED = "none";
const USERS_KEY = ["aircall-users"];

// Lines are assigned in Aircall itself; this only says which Aircall user each member signs in as.
export const AircallMemberLinks = () => {
  const queryClient = useQueryClient();
  const usersQuery = useQuery({ queryKey: USERS_KEY, queryFn: getAircallUsers });

  const linkMutation = useMutation({
    mutationFn: linkAircallUser,
    onMutate: async ({ userId, aircallUserId }) => {
      await queryClient.cancelQueries({ queryKey: USERS_KEY });
      const previous = queryClient.getQueryData<AircallUsers>(USERS_KEY);
      queryClient.setQueryData<AircallUsers>(USERS_KEY, (data) =>
        data && {
          ...data,
          members: data.members.map((member) => {
            if (member.id === userId) return { ...member, aircallUserId };
            const taken =
              aircallUserId !== null && member.aircallUserId === aircallUserId;
            return taken ? { ...member, aircallUserId: null } : member;
          }),
        }
      );
      return { previous };
    },
    onError: (error, _vars, context) => {
      queryClient.setQueryData(USERS_KEY, context?.previous);
      toast.error(getApiErrorMessage(error, "Failed to update Aircall link"));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: USERS_KEY });
      queryClient.invalidateQueries({ queryKey: ["aircall-me"] });
    },
  });

  if (usersQuery.isPending) {
    return (
      <Card className="flex items-center justify-center p-8">
        <Spinner />
      </Card>
    );
  }

  if (usersQuery.isError) {
    return (
      <Card className="p-8 text-sm text-destructive">
        {getApiErrorMessage(usersQuery.error, "Failed to load Aircall users")}
      </Card>
    );
  }

  const { aircallUsers, members } = usersQuery.data;

  return (
    <Card className="gap-0 overflow-hidden p-0">
      <div className="p-6">
        <h2 className="text-lg font-semibold text-primary">Team phones</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Link each member to their Aircall user. Only linked members get the
          dialer. Lines are assigned to Aircall users in the Aircall dashboard.
        </p>
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Member</TableHead>
              <TableHead className="w-64">Aircall user</TableHead>
              <TableHead>Lines</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((member) => {
              const linked = aircallUsers.find(
                (user) => user.id === member.aircallUserId
              );
              return (
                <TableRow key={member.id}>
                  <TableCell>
                    <div className="font-medium">{member.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {member.email}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Select
                      value={String(member.aircallUserId ?? NOT_LINKED)}
                      onValueChange={(value) =>
                        linkMutation.mutate({
                          userId: member.id,
                          aircallUserId:
                            value === NOT_LINKED ? null : Number(value),
                        })
                      }
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NOT_LINKED}>Not linked</SelectItem>
                        {aircallUsers.map((user) => (
                          <SelectItem key={user.id} value={String(user.id)}>
                            {user.name} ({user.email})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      {linked?.numbers.map((line) => (
                        <Badge key={line.id} variant="outline">
                          {line.name} {line.digits}
                          {!line.recording && " (recording off)"}
                        </Badge>
                      ))}
                      {linked && linked.numbers.length === 0 && (
                        <span className="text-sm text-muted-foreground">
                          No lines assigned in Aircall
                        </span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
};
