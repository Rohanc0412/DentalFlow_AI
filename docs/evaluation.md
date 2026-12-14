# Evaluation and evidence

Milestone 13 comparative benchmarking and Milestone 14 deployment are intentionally deferred. The portfolio presents local correctness checks and mock workflow evidence. [Implementation tracker](implementation-status.md)

| Evidence                                | What it supports                                                               | Scope                                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Vitest suite and 85% critical line gate | Repeatable checks over critical TypeScript modules                             | Coverage describes executed code. It provides no model-accuracy measure                             |
| pgTAP and authenticated integration     | Local SQL constraints, role policies and service integration                   | Scoped fixture sizes and actions                                                                    |
| Chromium and axe                        | End-to-end behavior and selected accessibility checks                          | Chromium, fixture workflows and specified viewport sizes                                            |
| Earlier assistant mock evaluation       | Reproducible retrieval experiment with labeled fictional policies and fixtures | Deterministic vectors and mock generation. See [assistant evaluation](assistant.md#mock-evaluation) |
| AWS SAM package and mock dispatcher     | Template and handler packaging, job transitions and simulated transport        | Live SES acceptance and delivery require separate verification                                      |

Future evaluation requires labeled extraction fixtures and questions, separately authorized model requests, independently reviewed ground truth, cost and latency collection, an authorized non-AI load-test target, and documented raw timings for manual versus assisted review. See the [Milestone 13 PDF](milestones/13_benchmarking_and_evaluation.pdf) and [verification report](final-verification.md).
