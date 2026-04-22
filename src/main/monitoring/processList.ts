import si from "systeminformation";

import type { ProcessEntry } from "../../shared/types";

export async function getRunningProcesses(): Promise<ProcessEntry[]> {
  const response = await si.processes();

  return response.list.slice(0, 150).map((process) => ({
    pid: process.pid,
    name: process.name,
    path: process.path,
    cpu: process.pcpu,
    memory: process.memRss,
  }));
}
