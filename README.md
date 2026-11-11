# Journaling Simulator (Operating Systems)

**Live demo:** https://marcoskich.github.io/so-sim-journaling/

An interactive, browser-based simulator that shows, step by step, how a journaling file system (in the style of ext3/ext4) keeps its structures consistent when a power failure happens in the middle of a write.

## Purpose

This simulator was created **for educational purposes only**. It was built to support Operating Systems classes and gives a brief, high-level view of how journaling works in file systems. It is not a faithful implementation of any real file system and should not be used as a technical reference for one.

## What it shows

The simulation follows the creation of a file (`A.txt`, with two data blocks) and displays three areas side by side:

1. **Memory / prepared changes**: modifications that have not necessarily been persisted yet.
2. **Persisted journal**: the on-disk log; only a valid commit record allows replay.
3. **File system on disk**: data and metadata in their final locations.

You can advance one step at a time, trigger a **power failure** at any point and then run **recovery** to see what is kept, what is discarded and why.

Two journaling modes are available:

- **ORDERED**: data blocks are written to their final location before the metadata transaction is committed; only metadata goes through the journal.
- **FULL** (data journaling): both data and metadata are written to the journal before the commit.

### Suggested experiments

1. Advance to step 5, trigger a power failure and recover (failure before commit).
2. Reset, advance to step 6, trigger a power failure and recover (failure after commit, before checkpoint).

## Simplifications

To keep the focus on the core ideas, the model deliberately leaves out many details of real systems: a single transaction, no concurrency, no writeback mode, no detailed cache modeling, no checksums or write barriers. A real journal is circular and groups many operations into each transaction.

## Running locally

No installation or internet connection is needed. Clone the repository and open `index.html` in a browser.

The interface is in Portuguese (Brazil).

## Author

Marcos Kich, Universidade do Vale do Rio dos Sinos (Unisinos).
