import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { usePageTrail } from "../components/Shell";
import { PageHeader } from "../components/ui";
import { projectQuery, workDetailQuery } from "../features/engineering/queries";
import { TicketDetail } from "../features/engineering/TicketDetail";

/** A ticket on its own page, with an address that can be shared. */
export function TicketPage() {
  const { projectId = "", workId = "" } = useParams();
  const project = useQuery(projectQuery(projectId));
  const item = useQuery(workDetailQuery(workId));
  const projectName = project.data?.data.name;
  const reference = item.data?.data.reference;
  usePageTrail(
    projectName && reference
      ? [{ label: projectName, to: `/engineering/${projectId}` }, { label: reference }]
      : null,
  );

  if (item.isError) {
    return (
      <div className="grid gap-4">
        <PageHeader title="Work item not found" description="It may have been removed, or it is not in your workspace." />
        <Link to={`/engineering/${projectId}`} className="text-[13px] font-medium text-primary">
          Back to the project
        </Link>
      </div>
    );
  }

  return <TicketDetail projectId={projectId} workId={workId} layout="page" />;
}
