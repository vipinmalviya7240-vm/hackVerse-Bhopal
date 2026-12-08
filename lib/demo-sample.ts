export const DEMO_SAMPLE_TITLE = 'Operating Systems: Processes, Scheduling & Deadlocks';

export const DEMO_SAMPLE_NOTES = `OPERATING SYSTEMS — LECTURE 4: PROCESSES, SCHEDULING & DEADLOCKS

1. Process vs. Thread
A process is a program in execution with its own isolated virtual address space, file descriptors, and OS resources. A thread is the smallest unit of CPU execution inside a process. Threads within the same process share the heap, global variables, and open files, but every thread keeps its own stack, program counter, and CPU registers. Because threads share memory, switching between threads of the same process is much faster than switching between two separate processes.

2. Process States and Context Switching
During its lifetime, a process moves between five core states: New, Ready, Running, Waiting (Blocked), and Terminated. A process in the Ready state has everything it needs to run and is simply waiting for the CPU scheduler to pick it. A process moves from Running to Waiting when it requests a slow I/O operation or waits for an event, not when its CPU time slice expires—when a time slice expires, the OS preempts it directly back to the Ready queue. During a context switch, the OS saves the current process's CPU state into its Process Control Block (PCB) and loads the next process's PCB; context switching is pure overhead because no useful user work runs during the switch.

3. Preemptive vs. Non-Preemptive CPU Scheduling
In non-preemptive scheduling (such as First-Come, First-Served or non-preemptive SJF), once a process gets the CPU, it keeps running until it terminates or voluntarily blocks for I/O. In preemptive scheduling (such as Round Robin or Shortest Remaining Time First), the OS can forcibly interrupt a running process when a higher-priority task arrives or a time quantum expires. Round Robin prevents starvation by giving every ready process a fixed time quantum, but choosing a time quantum that is too small causes excessive context-switch overhead, while choosing one that is too large makes Round Robin behave like FCFS.

4. Coffman's Four Necessary Conditions for Deadlock
A deadlock occurs when a set of processes are permanently blocked because each process holds at least one resource and waits for another resource held by someone else in the set. Deadlock can occur ONLY if all four Coffman conditions hold simultaneously:
- Mutual Exclusion: at least one resource cannot be shared and can be held by only one process at a time.
- Hold and Wait: a process holds at least one allocated resource while waiting to acquire additional resources.
- No Preemption: resources cannot be forcibly taken away from a process; they must be released voluntarily.
- Circular Wait: a closed chain of processes exists where each process waits for a resource held by the next process in the chain.
Breaking even a single one of these four conditions makes deadlock impossible.

5. Deadlock vs. Starvation
Deadlock and starvation are often confused, but they are fundamentally different. In deadlock, processes are stuck forever because of a circular dependency and cannot make progress unless external intervention breaks the cycle. In starvation (also called indefinite blocking), a ready process is perpetually denied CPU time or resources because other higher-priority processes keep cutting ahead of it—even though resources are actively being used and released by other processes. A common fix for priority-scheduling starvation is aging, which gradually increases the priority of a process the longer it waits.

6. Deadlock Avoidance and the Banker's Algorithm
Deadlock prevention eliminates one of Coffman's four conditions upfront, whereas deadlock avoidance dynamically inspects every resource request before granting it. The Banker's Algorithm checks whether granting a request leaves the system in a safe state—meaning there exists at least one safe execution sequence in which every process can obtain its remaining maximum needed resources and finish. An unsafe state does NOT guarantee that a deadlock has already happened or will definitely happen; it only means the OS can no longer guarantee that deadlock will be avoided. To run the Banker's Algorithm, every process must declare its maximum resource demand in advance.`;
