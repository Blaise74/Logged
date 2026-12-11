import SwiftUI

private let cyan = Color(red: 0.859, green: 0.988, blue: 0.016) // lime #DBFC04
private let sand = Color(red: 0.96, green: 0.78, blue: 0.42)
private let muted = Color(red: 0.725, green: 0.682, blue: 0.875) // lilac #B9AEDF

struct ContentView: View {
  @EnvironmentObject var store: SummaryStore

  var body: some View {
    NavigationStack {
      TimelineView(.periodic(from: .now, by: 60)) { context in
        List {
          let s = store.summary
          let clear = Date(timeIntervalSince1970: s.noFlyUntil / 1000)
          if clear > context.date {
            Section {
              VStack(alignment: .leading, spacing: 2) {
                Text("NO FLYING").font(.caption2.bold()).foregroundStyle(sand)
                Text(clear, style: .timer).font(.system(.title2, design: .rounded).bold()).monospacedDigit()
                Text("Clear at \(clear.formatted(date: .omitted, time: .shortened))").font(.caption2).foregroundStyle(muted)
              }
              .padding(.vertical, 4)
            }
          }

          Section {
            HStack {
              Stat(value: "\(s.dives)", label: s.dives == 1 ? "dive" : "dives")
              Spacer()
              Stat(value: String(format: "%.0f", s.hours), label: "hours")
            }
          }

          if s.recent.isEmpty {
            Text("Open Logged on your iPhone to send your dives here.")
              .font(.footnote).foregroundStyle(muted)
          } else {
            Section("Recent dives") {
              ForEach(s.recent) { d in
                VStack(alignment: .leading, spacing: 2) {
                  Text(d.site.isEmpty ? "Unnamed site" : d.site).font(.headline).lineLimit(1)
                  HStack(spacing: 6) {
                    Text(String(format: "%.1f m", d.depth)).foregroundStyle(cyan)
                    Text("\(d.minutes) min")
                    Spacer()
                    Text(Date(timeIntervalSince1970: d.at / 1000), format: .dateTime.day().month())
                      .foregroundStyle(muted)
                  }
                  .font(.caption)
                }
              }
            }
          }
        }
      }
      .navigationTitle("Logged")
    }
    .tint(cyan)
  }
}

private struct Stat: View {
  let value: String
  let label: String
  var body: some View {
    VStack(alignment: .leading, spacing: 0) {
      Text(value).font(.system(.title, design: .rounded).bold()).foregroundStyle(cyan)
      Text(label).font(.caption2).foregroundStyle(muted)
    }
  }
}
